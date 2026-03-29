import os
import sys
import glob
import re
import time
import argparse
from difflib import SequenceMatcher
import pdfplumber
import pytesseract
from pdf2image import convert_from_path
from PIL import ImageEnhance
from pydantic import BaseModel, Field
from google import genai
from rich.console import Console
from rich.progress import Progress, SpinnerColumn, TextColumn, TimeElapsedColumn

console = Console()

class ExtractedCode(BaseModel):
    code_type: str = Field(description="e.g., 'PAN', 'GSTIN', 'EPF', 'ESI', 'CIN', etc.")
    value: str

class DocumentData(BaseModel):
    filename: str
    document_type: str = Field(description="e.g., 'GST Certificate', 'PAN Card', 'EPF Registration', 'ESI Certificate', 'Experience Certificate', 'ITR / Income Tax Return', 'Unknown', 'FAILED'")
    extracted_codes: list[ExtractedCode] = Field(description="Alphanumeric codes found (GSTIN, PAN, EPF, ESI).")
    legal_name: str | None = Field(description="Legal Name of the entity/person. For PAN Cards, find the 'Name' block. If failed, use 'FAILED'.")
    address: str | None = Field(description="Registered address. If failed, use 'FAILED'.")
    registration_date: str | None = Field(description="Date of registration. If failed, use 'FAILED'.")
    validity_period: str | None = Field(description="Validity period. If failed, use 'FAILED'.")
    turnover: str | None = Field(description="Financial turnover or gross total income (important for ITRs).")

class VerificationReport(BaseModel):
    cross_check_status: str = "PENDING"
    verification_errors: list[str] = []
    verified_legal_name: str | None = None
    verified_turnover: str | None = None
    documents: list[DocumentData] = []

def extract_text_from_pdf(pdf_path: str) -> str:
    text = ""
    try:
        with pdfplumber.open(pdf_path) as pdf:
            for i, page in enumerate(pdf.pages):
                page_text = page.extract_text()
                if page_text:
                    text += f"\n--- PAGE {i+1} ---\n" + page_text
    except Exception:
        pass

    if len(text.strip()) < 100:
        text = ""
        try:
            images = convert_from_path(pdf_path)
            for i, image in enumerate(images):
                # Apply High Contrast & Grayscale to aid OCR on hard-to-read PAN cards
                enhancer = ImageEnhance.Contrast(image)
                img_enhanced = enhancer.enhance(2.0).convert('L')
                
                page_text = pytesseract.image_to_string(img_enhanced)
                text += f"\n--- PAGE {i+1} ---\n" + page_text
        except Exception as e:
            console.print(f"[bold red]OCR failed for {os.path.basename(pdf_path)}: {e}[/bold red]")
            
    return text

def analyze_document(client: genai.Client, text: str, filename: str) -> DocumentData:
    prompt = f"""You are an expert KYC & Onboarding Analyst. 
Analyze the following document text and classify its type (e.g., GST Certificate, PAN Card, EPF Registration, ESI Certificate, Experience Certificate, ITR).
Extract all relevant identification codes (PAN, GSTIN, EPF, ESI), Legal Name, Address, Dates, and Turnover.

CRITICAL INSTRUCTIONS:
- For PAN Cards: Look extremely carefully for labels like "Name", "Father's Name", or a 10-character alphanumeric string below the Income Tax Department header.
- For ITRs (Income Tax Returns): Look for "Gross Total Income" or "Turnover" values and map them to the `turnover` field.

Filename to include in output: {filename}

Document Text:
{text}
"""
    max_retries = 5
    current_model = 'gemini-1.5-flash'
    for attempt in range(max_retries):
        try:
            response = client.models.generate_content(
                model=current_model,
                contents=prompt,
                config={
                    'response_mime_type': 'application/json',
                    'response_schema': DocumentData,
                    'temperature': 0.1,
                },
            )
            return DocumentData.model_validate_json(response.text)
        except Exception as e:
            err_str = str(e)
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                if current_model == 'gemini-1.5-flash':
                    console.print("\n[bold yellow]Model 1.5 Flash Exhausted. Switching to 1.5 Pro for backup.[/bold yellow]")
                    current_model = 'gemini-1.5-pro'
                    time.sleep(12)
                    continue
                    
                wait_time = 15
                match = re.search(r'Retry in (\d+)s', err_str)
                if match:
                    wait_time = int(match.group(1)) + 1
                elif re.search(r'in (\d+\.\d+)s', err_str):
                    match = re.search(r'in (\d+\.\d+)s', err_str)
                    wait_time = int(float(match.group(1))) + 2
                    
                console.print(f"\n[bold yellow]⚠️ AI is taking a short break (Too many files!)[/bold yellow]\n[italic]Auto-pausing for {wait_time}s before retrieving [bold]{filename}[/bold]...[/italic]")
                time.sleep(wait_time)
            elif "validation errors" in err_str.lower():
                console.print(f"\n[yellow]⚠️ Output validation failed for {filename}. Retrying {attempt + 1}/{max_retries}...[/yellow]")
                time.sleep(2)
            else:
                console.print(f"\n[bold red]❌ Unrecoverable AI Error for {filename}: {e}[/bold red]")
                break
                
    console.print(f"\n[bold red]❌ Failed to analyze {filename} after {max_retries} attempts.[/bold red]")
    return DocumentData(
        filename=filename, 
        document_type="FAILED", 
        extracted_codes=[],
        legal_name="FAILED",
        address="FAILED",
        registration_date="FAILED",
        validity_period="FAILED",
        turnover="FAILED"
    )

def parse_pan_from_gstin(gstin: str) -> str | None:
    if len(gstin) >= 15:
        clean_gstin = re.sub(r'[^A-Z0-9]', '', gstin.upper())
        if len(clean_gstin) >= 15:
            pan_part = clean_gstin[2:12]
            if re.match(r'^[A-Z]{5}[0-9]{4}[A-Z]$', pan_part):
                return pan_part
    return None

def verify_documents(docs: list[DocumentData]) -> VerificationReport:
    report = VerificationReport(documents=docs)
    
    # --- PAN AUDIT ---
    detected_pans = set()
    pan_sources = {}
    
    for doc in docs:
        for code in doc.extracted_codes:
            ctype = code.code_type.upper()
            cval = code.value.upper()
            clean_val = re.sub(r'[^A-Z0-9]', '', cval)
            
            if 'PAN' in ctype:
                if re.match(r'^[A-Z]{5}[0-9]{4}[A-Z]$', clean_val):
                    detected_pans.add(clean_val)
                    pan_sources[clean_val] = pan_sources.get(clean_val, []) + [doc.filename]
            elif 'GSTIN' in ctype or 'GST' in ctype:
                pan_from_gst = parse_pan_from_gstin(clean_val)
                if pan_from_gst:
                    detected_pans.add(pan_from_gst)
                    pan_sources[pan_from_gst] = pan_sources.get(pan_from_gst, []) + [f"{doc.filename} (from GSTIN)"]
                    
    if len(detected_pans) > 1:
        report.cross_check_status = "FAIL"
        err_msg = f"Multiple conflicting PANs detected across documents: {pan_sources}"
        report.verification_errors.append(err_msg)
        console.print(f"[bold red]❌ VERIFICATION FAILURE: {err_msg}[/bold red]")
    elif len(detected_pans) == 1:
        report.cross_check_status = "PASS"
        console.print(f"[bold green]✅ CROSS-CHECK PASSED: Unified PAN verified across documents: {list(detected_pans)[0]}[/bold green]")
    else:
        report.cross_check_status = "WARNING"
        console.print("[yellow]⚠️ WARNING: No valid PAN found across any documents to cross-check.[/yellow]")

    # --- LEGAL NAME & SOURCE PRIORITY (GOLD: GST/PAN) ---
    all_names = []
    gst_name = None
    pan_name = None
    
    for doc in docs:
        if not doc.legal_name or doc.legal_name == "FAILED": continue
        all_names.append((doc.filename, doc.legal_name))
        dt = doc.document_type.upper()
        if "GST" in dt:
            gst_name = doc.legal_name
        elif "PAN" in dt:
            pan_name = doc.legal_name
            
    # Priority Hierarchy
    if gst_name:
        report.verified_legal_name = gst_name
    elif pan_name:
        report.verified_legal_name = pan_name
    elif all_names:
        report.verified_legal_name = all_names[0][1]

    # --- FUZZY NAME AUDIT ---
    if report.verified_legal_name:
        base_clean = re.sub(r'(?i)\b(m/s|ms\.|ms|shree|shri|mr|mrs|udaipur)\b|\W', '', report.verified_legal_name).lower().strip()
        for fname, name in all_names:
            compare_clean = re.sub(r'(?i)\b(m/s|ms\.|ms|shree|shri|mr|mrs|udaipur)\b|\W', '', name).lower().strip()
            if base_clean and compare_clean and base_clean != compare_clean:
                sim = SequenceMatcher(None, base_clean, compare_clean).ratio()
                if sim < 0.85:
                    err_msg = f"Name Variation Detected: '{name}' in {fname} differs notably from Master Name '{report.verified_legal_name}'"
                    if err_msg not in report.verification_errors:
                        report.verification_errors.append(err_msg)
                        console.print(f"[yellow]⚠️ {err_msg}[/yellow]")

    # --- ADDRESS AUDIT ---
    all_addrs = []
    for doc in docs:
        if not doc.address or doc.address == "FAILED" or len(doc.address) < 5: continue
        all_addrs.append((doc.filename, doc.address))
        
    for i in range(len(all_addrs)):
        for j in range(i+1, len(all_addrs)):
            fname1, addr1 = all_addrs[i]
            fname2, addr2 = all_addrs[j]
            words1 = set(re.findall(r'\b[a-zA-Z]{4,}\b', addr1.lower()))
            words2 = set(re.findall(r'\b[a-zA-Z]{4,}\b', addr2.lower()))
            # Remove extremely common words just in case
            common = {"india", "street", "road", "block", "nagar", "colony"}
            words1 = words1 - common
            words2 = words2 - common
            
            if len(words1) >= 2 and len(words2) >= 2:
                overlap = words1.intersection(words2)
                if len(overlap) == 0:
                    err_msg = f"Potential Address Mismatch Detected: [{fname1}] vs [{fname2}]"
                    if err_msg not in report.verification_errors:
                        report.verification_errors.append(err_msg)
                        console.print(f"[yellow]⚠️ {err_msg}[/yellow]")

    # --- TURNOVER SOURCE PRIORITY (GOLD: ITR) ---
    for doc in docs:
        if "ITR" in doc.document_type.upper() or "INCOME TAX" in doc.document_type.upper():
            if doc.turnover and doc.turnover != "FAILED":
                report.verified_turnover = doc.turnover
                break

    return report

def main():
    folder_path = "client_docs"
    if not os.path.exists(folder_path):
        os.makedirs(folder_path)
        console.print(f"[yellow]Created folder '{folder_path}'. Please add sample PDFs and run again.[/yellow]")
        sys.exit(0)
        
    pdf_files = glob.glob(os.path.join(folder_path, "*.pdf"))
    if not pdf_files:
        console.print(f"[yellow]No PDFs found in '{folder_path}'. Please add documents.[/yellow]")
        sys.exit(0)
        
    from dotenv import load_dotenv
    load_dotenv()
    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        console.print("[bold red]Missing API Key in .env[/bold red]")
        sys.exit(1)
    client = genai.Client(api_key=api_key)
    
    console.print(f"[bold blue]Starting Webier Onboarding Engine. Found {len(pdf_files)} documents.[/bold blue]")
    
    analyzed_docs = []
    
    with Progress(
        SpinnerColumn(),
        TextColumn("[progress.description]{task.description}"),
        TimeElapsedColumn(),
        console=console
    ) as progress:
        task = progress.add_task(f"Processing 0/{len(pdf_files)} documents...", total=len(pdf_files))
        
        for i, pdf_file in enumerate(pdf_files):
            filename = os.path.basename(pdf_file)
            progress.update(task, description=f"Processing ({i+1}/{len(pdf_files)}): [cyan]{filename}[/cyan]")
            
            text = extract_text_from_pdf(pdf_file)
            if text.strip():
                progress.update(task, description=f"Analyzing with AI ({i+1}/{len(pdf_files)}): [magenta]{filename}[/magenta]")
                doc_data = analyze_document(client, text, filename)
                analyzed_docs.append(doc_data)
                
            progress.update(task, advance=1)
            
            if i < len(pdf_files) - 1:
                progress.update(task, description=f"Throttling (12s limit) for ({i+1}/{len(pdf_files)})...")
                time.sleep(12)
                
    console.print("\n[bold cyan]Performing Cross-Check Verification...[/bold cyan]")
    final_report = verify_documents(analyzed_docs)
    
    output_file = "verified_client_profile.json"
    with open(output_file, "w", encoding="utf-8") as f:
        f.write(final_report.model_dump_json(indent=2))
        
    console.print(f"\n[bold green]Onboarding processed! Verification data saved to {output_file}[/bold green]")

if __name__ == "__main__":
    main()
