import fitz
import json
import os
import sys
import argparse
from pydantic import BaseModel, Field
from google import genai
from rich.console import Console

console = Console()

class FieldMapping(BaseModel):
    exact_label_in_pdf: str = Field(description="The EXACT text label found on the page to search for structurally, e.g., 'Name of the tenderer / firm', 'GST Registration No.', etc.")
    value_to_fill: str = Field(description="The data value to physically stamp into the document.")

class PageBlueprint(BaseModel):
    fields: list[FieldMapping] = Field(description="List of fields to inject onto the document.")

def get_profile_data():
    try:
        with open("verified_client_profile.json") as f:
            return json.load(f)
    except Exception as e:
        console.print(f"[red]Error loading verified profile: {e}[/red]")
        sys.exit(1)

def main():
    console.print("\n[bold blue]🚀 Firing up Webier Auto-Filler Engine...[/bold blue]")
    
    profile = get_profile_data()
    
    # 1. Pull best available manual/auto data
    legal_name = profile.get("verified_legal_name", "Unknown Name")
    address = "Not Found"
    for doc in profile.get("documents", []):
        if doc.get("address") and doc.get("address") != "FAILED":
            address = doc.get("address")
            break
            
    gstin = "Not Found"
    pan = "Not Found"
    for doc in profile.get("documents", []):
        for code in doc.get("extracted_codes", []):
            if "GST" in code.get("code_type", "").upper():
                gstin = code.get("value", "Not Found")
            if "PAN" in code.get("code_type", "").upper():
                pan = code.get("value", "Not Found")
                
    console.print(f"[cyan]Loaded Master Profile[/cyan] -> Name: {legal_name} | PAN: {pan} | GSTIN: {gstin}")
    
    parser = argparse.ArgumentParser(description="Webier Auto-Filler Engine")
    parser.add_argument("--file", required=True, help="Path to the Tender PDF document")
    args = parser.parse_args()
    
    pdf_path = args.file
    basename = os.path.splitext(os.path.basename(pdf_path))[0]
    
    # Let's run a test on Page 12 (The Profile) first to check the alignment
    target_page_num = 12
    
    if not os.path.exists(pdf_path):
        console.print(f"[bold red]Cannot find original {pdf_path}[/bold red]")
        sys.exit(1)
        
    blueprint_path = f"tender_master_blueprint_{basename}.json"
    if not os.path.exists(blueprint_path):
        console.print(f"[bold red]Cannot find blueprint {blueprint_path}. Run tender_parser.py first.[/bold red]")
        sys.exit(1)
        
    with open(blueprint_path, "r", encoding="utf-8") as f:
        blueprint = json.load(f)
        console.print(f"[cyan]Loaded Project Blueprint:[/cyan] {blueprint_path}")
        
    doc = fitz.open(pdf_path)
    page_idx = target_page_num - 1
    if page_idx >= len(doc):
        console.print(f"[red]Error: Document does not extend to page {target_page_num}[/red]")
        sys.exit(1)
        
    page = doc[page_idx]
    page_text = page.get_text()
    
    # 2. Use Gemini to perfectly pair our values with the physical labels available on the document page
    prompt = f"""You are a structural mapping architect. I need to automatically fill a government PDF form programmatically using its raw text.
Review the exact text of this page, and specifically identify the localized label strings (character for character exactly as they appear) that prompt for:
1. Legal Name / Name of the tenderer
2. PAN Number
3. GST Registration No
4. Registered Address

Here is our pre-verified Master Client Data:
- Name: {legal_name}
- PAN: {pan}
- GST: {gstin}
- Address: {address}

Return a list of FieldMappings. 'exact_label_in_pdf' MUST perfectly match a contiguous substring found in the raw text so the Python bot can search for it geometrically via Regex/PyMuPDF (preferably mapping to the exact colon e.g. "Name of the tenderer / firm :").

Raw Extract of Page {target_page_num}:
{page_text}
"""

    from dotenv import load_dotenv
    load_dotenv()
    api_key = os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY")
    if not api_key:
        console.print("[bold red]Missing API Key in .env[/bold red]")
        sys.exit(1)
    client = genai.Client(api_key=api_key)
    
    console.print(f"[magenta]Executing AI Structural Mapping for Page {target_page_num}...[/magenta]")
    
    mapping_data = None
    max_retries = 5
    import re, time
    for attempt in range(max_retries):
        try:
            response = client.models.generate_content(
                model=os.environ.get("MODEL_NAME", "gemini-3.1-flash-lite"),
                contents=prompt,
                config={
                    'response_mime_type': 'application/json',
                    'response_schema': PageBlueprint,
                    'temperature': 0.1
                },
            )
            mapping_data = PageBlueprint.model_validate_json(response.text)
            break
        except Exception as e:
            err_str = str(e)
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                wait_time = 15
                match = re.search(r'Retry in (\d+)s', err_str)
                if match:
                    wait_time = int(match.group(1)) + 1
                elif re.search(r'in (\d+\.\d+)s', err_str):
                    match = re.search(r'in (\d+\.\d+)s', err_str)
                    wait_time = int(float(match.group(1))) + 2
                    
                console.print(f"\n[yellow]⚠️ Quota exceeded! Waiting {wait_time}s before retry {attempt + 1}/{max_retries}...[/yellow]")
                time.sleep(wait_time)
            else:
                console.print(f"\n[bold red]❌ Unrecoverable AI Error: {e}[/bold red]")
                sys.exit(1)
    
    if not mapping_data:
        console.print(f"\n[bold red]❌ Failed to map page {target_page_num} after {max_retries} attempts.[/bold red]")
        sys.exit(1)
    
    console.print("\n[bold cyan]Stamping Sequence Initiated:[/bold cyan]")
    # 3. Use PyMuPDF localized coordinate search
    for fm in mapping_data.fields:
        rects = page.search_for(fm.exact_label_in_pdf)
        if rects:
            r = rects[0]
            # Standard forms expect text immediately to the right of the label box
            x_stamp = r.x1 + 8
            # Align perfectly to baseline by nudging up from bounding box bottom
            y_stamp = r.y1 - 2
            
            # If the x coordinate overflows the page, drop it to next line
            if x_stamp + 100 > page.rect.width:
                x_stamp = r.x0
                y_stamp = r.y1 + 12
                
            console.print(f"  [green]✓ Stamped[/green] [yellow]'{fm.value_to_fill[:25]}...'[/yellow] assigned to label [italic]'{fm.exact_label_in_pdf}'[/italic] -> (X:{x_stamp:.0f}, Y:{y_stamp:.0f})")
            
            page.insert_text(
                fitz.Point(x_stamp, y_stamp),
                fm.value_to_fill[:100], # Trim super long addresses
                fontsize=11,
                fontname="helv",
                color=(0, 0, 0.8) # Pro Blue Ink
            )
        else:
            console.print(f"  [red]✗ Missed[/red] Physical label '{fm.exact_label_in_pdf}' not found geometrically. AI mapping failed.")

    # 4. Universal Verification Footer Stamp
    rect = page.rect
    # Bottom right
    stamp_x = rect.width - 240
    stamp_y = rect.height - 25
    page.insert_text(
        fitz.Point(stamp_x, stamp_y),
        "Verified & Drafted by Webier Engine",
        fontsize=10,
        fontname="helv",
        color=(0.4, 0.4, 0.4) 
    )
    
    out_file = f"Webier_Final_Bid_{basename}.pdf"
    doc.save(out_file)
    console.print(f"\n[bold green]Compilation Complete! Generated output: {out_file}[/bold green]\n")

if __name__ == "__main__":
    main()
