import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const PROJECT_ROOT = path.join(process.cwd(), '..');
const VAULT_DIR = path.join(PROJECT_ROOT, 'uploads', 'vault');
const STATUS_FILE = path.join(PROJECT_ROOT, 'data', 'status.json');

export async function GET() {
    try {
        await fs.mkdir(VAULT_DIR, { recursive: true });
        const files = await fs.readdir(VAULT_DIR);
        
        // Filter out non-PDF/Image artifacts natively
        const validFiles = files.filter(f => f.endsWith('.pdf') || f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg'));
        
        return NextResponse.json({ files: validFiles });
    } catch (e) {
        return NextResponse.json({ files: [] });
    }
}

export async function DELETE(request: Request) {
    try {
        const { filename } = await request.json();
        if (!filename) return NextResponse.json({ success: false, error: 'Target omitted' }, { status: 400 });

        // Physical Deletion
        const filePath = path.join(VAULT_DIR, filename);
        await fs.unlink(filePath);

        // Natively update the global `status.json` polling hook so UI tracks the AI sync update if running
        // Or we can just re-run onboarding processor to strictly eliminate the deleted Node payload from the profiles.
        // For performance, we'll avoid triggering the Processor blindly until the human drops a replacement.
        return NextResponse.json({ success: true, message: 'Node payload eradicated.' });
    } catch (e: any) {
        console.error('Failed to delete vault file:', e);
        return NextResponse.json({ success: false, error: e.message }, { status: 500 });
    }
}
