import os
import sys
import argparse
import pdfplumber
import pytesseract
from pdf2image import convert_from_path
from pydantic import BaseModel, Field
from google import genai
from rich.console import Console

console = Console()

class ExtractedField(BaseModel):
    value: str | None = Field(description="The extracted value.")
    page_number: int | None = Field(description="The page number where this information was found in the document.")

class ImportantDates(BaseModel):
    bid_submission_deadline: ExtractedField
    emd_payment_date: ExtractedField
    opening_date: ExtractedField

class Financials(BaseModel):
    tender_fee: ExtractedField
    emd_amount: ExtractedField
    estimated_project_value: ExtractedField

class SubmissionDetails(BaseModel):
    officer_designation: ExtractedField = Field(description="The designation of the officer to whom the tender is submitted.")
    office_address: ExtractedField = Field(description="The physical address where the tender should be submitted.")
    tender_id: ExtractedField = Field(description="The unique Tender ID or NIT Number.")

class FormEntry(BaseModel):
    form_type: str = Field(description="E.g., Annexure, Section, Proforma, Appendix")
    title: str = Field(description="The title of the form")
    page_number: int | None
    requires_signature: bool = Field(description="True if the form explicitly requires a signature or data entry by the bidder.")

class TenderBlueprint(BaseModel):
    eligibility_criteria: ExtractedField = Field(description="Concise summary of eligibility criteria, certifications, turnover requirements.")
    submission_details: SubmissionDetails
    important_dates: ImportantDates
    financials: Financials
    technical_specs: ExtractedField = Field(description="Summary of the actual work required.")
    form_registry: list[FormEntry] = Field(description="List of all Annexures, Sections, or Proformas that require signature or data entry.")

def extract_text_from_pdf(pdf_path: str) -> str:
    """Extracts text from a PDF, appending '--- PAGE X ---' markers."""
    text = ""
    console.print(f"[cyan]Attempting to extract text from {pdf_path}...[/cyan]")
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for i, page in enumerate(pdf.pages):
                page_text = page.extract_text()
                if page_text:
                    text += f"\n\n--- PAGE {i+1} ---\n\n" + page_text
    except Exception as e:
        console.print(f"[yellow]Error during initial parsing: {e}. Assuming scanned formatting.[/yellow]")

    if len(text.strip()) < 200:
        console.print("[yellow]Minimal text found. Document is likely a scanned PDF. Falling back to OCR...[/yellow]")
        text = ""
        try:
            images = convert_from_path(pdf_path)
            for i, image in enumerate(images):
                console.print(f"  [cyan]Running OCR on page {i + 1}/{len(images)}...[/cyan]")
                page_text = pytesseract.image_to_string(image)
                text += f"\n\n--- PAGE {i+1} ---\n\n" + page_text
        except Exception as e:
            console.print(f"[bold red]Error during OCR: {e}[/bold red]")
            sys.exit(1)
            
    if not text.strip():
        console.print("[bold red]Failed to extract any text from the PDF.[/bold red]")
        sys.exit(1)
        
    return text

def push_telemetry(progress: int, message: str):
    import json, os
    status_file = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "status.json")
    try:
        os.makedirs(os.path.dirname(status_file), exist_ok=True)
        with open(status_file, "w") as f:
            json.dump({"status": "Processing", "progress": progress, "message": message}, f)
    except Exception as e:
        pass

def check_for_risk_flags(text: str):
    """Scans for risk flags."""
    flags_found = False
    lower_text = text.lower()
    
    if "penalty clause" in lower_text or "penalty clauses" in lower_text or "liquidated damages" in lower_text:
        console.print("[bold red]⚠️ RISK FLAG DETECTED: Penalty Clause mentioned in the document.[/bold red]")
        flags_found = True
        
    if "bank guarantee" in lower_text or "bank guarantees" in lower_text:
         console.print("[bold red]⚠️ RISK FLAG DETECTED: Bank Guarantee mentioned in the document.[/bold red]")
         flags_found = True
             
    if not flags_found:
        console.print("[green]No primary risk flags (Penalty Clause / Bank Guarantee) detected.[/green]")

def safe_generate_content(client: genai.Client, prompt: str, schema) -> str:
    import time, re, os
    model = os.environ.get("MODEL_NAME", "gemini-3.1-flash-lite")
    for attempt in range(5):
        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config={
                    'response_mime_type': 'application/json',
                    'response_schema': schema,
                    'temperature': 0.1,
                },
            )
            return response.text
        except Exception as e:
            err_str = str(e)
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                wait_time = 15
                if re.search(r'in (\d+\.\d+)s', err_str):
                    wait_time = int(float(re.search(r'in (\d+\.\d+)s', err_str).group(1))) + 2
                console.print(f"[yellow]⚠️ {model} exhausted (Attempt {attempt+1}/5). Cooling down {wait_time}s...[/yellow]")
                time.sleep(wait_time)
            else:
                console.print(f"[red]Model {model} failed: {e}[/red]")
                break
    console.print(f"[bold red]❌ AI model {model} completely exhausted.[/bold red]")
    sys.exit(1)

def extract_tender_data_with_ai(client: genai.Client, text: str) -> TenderBlueprint:
    """Initial extraction pass."""
    console.print("[cyan]Running Initial AI Extraction Pass for Blueprint...[/cyan]")
    prompt = (
        "You are an expert Tender Analyst. Analyze the following document and extract the required "
        "information into the predefined JSON schema. Important: the text contains '--- PAGE X ---' markers. "
        "Use these to accurately populate the `page_number` fields. "
        "If a specific piece of information is missing, use None or 'Not Specified'.\n\n"
        "Tender Document Text:\n"
    )
    
    response_text = safe_generate_content(client, prompt + text, TenderBlueprint)
    return TenderBlueprint.model_validate_json(response_text)

def run_self_correction_pass(client: genai.Client, text: str, initial_data: TenderBlueprint) -> TenderBlueprint:
    """Self-Correction pass to verify EMD and Submission Date."""
    console.print("[cyan]Running AI Self-Correction QA Pass...[/cyan]")
    prompt = f"""You are a strict QA auditor inspecting a Tender Document. Review the extracted JSON below against the original tender text.
Your strict mission:
1. Ensure the 'emd_amount' matches the exact EMD deposit requirement stated in the text.
2. Ensure the 'bid_submission_deadline' precisely captures the exact date and time mentioned.
3. Ensure 'office_address' and 'tender_id' are highly accurate.

If ANY of these values are slightly incorrect or vague, update them strictly based on the text. 
Return the completely verified and corrected JSON matching the schema.

Extracted Data to Verify:
{initial_data.model_dump_json(indent=2)}

Original Text:
{text}
"""

    response_text = safe_generate_content(client, prompt, TenderBlueprint)
    return TenderBlueprint.model_validate_json(response_text)

def main():
    parser = argparse.ArgumentParser(description="Webier Tender Architect Core Engine (V2)")
    parser.add_argument("--file", required=True, help="Path to the Tender PDF document")
    parser.add_argument("--output_dir", default=".", help="Directory to save the blueprint JSON")
    args = parser.parse_args()

    pdf_path = args.file
    if not os.path.exists(pdf_path):
        console.print(f"[bold red]Error: File '{pdf_path}' not found.[/bold red]")
        sys.exit(1)

    from dotenv import load_dotenv
    load_dotenv()
    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        console.print("[bold red]Missing API Key in .env[/bold red]")
        sys.exit(1)
    client = genai.Client(api_key=api_key)

    push_telemetry(10, "Securely reading tender documents...")
    text = extract_text_from_pdf(pdf_path)
    check_for_risk_flags(text)
    
    import time
    
    # Pass 1
    push_telemetry(40, "Webier AI mapping legal clauses...")
    blueprint_data = extract_tender_data_with_ai(client, text)
    
    # API Rate Limit Throttle
    console.print("[yellow]Throttling (12s) to strictly respect API limits...[/yellow]")
    push_telemetry(75, "Finalizing your bidding blueprint...")
    time.sleep(12)
    
    # Pass 2 (Verification)
    push_telemetry(90, "Executing self-correction verification pass...")
    final_data = run_self_correction_pass(client, text, blueprint_data)
    
    basename = os.path.splitext(os.path.basename(pdf_path))[0]
    os.makedirs(args.output_dir, exist_ok=True)
    output_path = os.path.join(args.output_dir, f"blueprint_{basename}.json")
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(final_data.model_dump_json(indent=2))
        
    console.print(f"[bold green]Successfully extracted hyper-granular tender setup! Saved to {output_path}[/bold green]")

if __name__ == "__main__":
    main()
