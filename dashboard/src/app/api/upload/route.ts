import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';

const execPromise = util.promisify(exec);
const PROJECT_ROOT = path.join(process.cwd(), '..');
const VAULT_DIR = path.join(PROJECT_ROOT, 'uploads', 'vault');
const TENDERS_DIR = path.join(PROJECT_ROOT, 'uploads', 'tenders');

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll('files') as File[];
    const uploadType = formData.get('type') as string || 'vault';

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files received.' }, { status: 400 });
    }

    const TARGET_DIR = uploadType === 'tender' ? TENDERS_DIR : VAULT_DIR;
    await fs.mkdir(TARGET_DIR, { recursive: true });

    let latestTenderFileName = '';

    for (const file of files) {
        if (typeof file === 'object' && 'name' in file) {
            const safeFilename = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_');
            const filePath = path.join(TARGET_DIR, safeFilename);
            const arrayBuffer = await file.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            await fs.writeFile(filePath, buffer);
            console.log(`[API Guard] Stored Object -> Path: ${TARGET_DIR} | Name: ${safeFilename}`);
            latestTenderFileName = safeFilename;
        }
    }

    const pythonScript = uploadType === 'tender' ? 'tender_parser.py' : 'onboarding_processor.py';
    
    // Concurrency API Guard tailored to the specific python script instance
    try {
        const { stdout } = await execPromise(`pgrep -f "python ${pythonScript}"`);
        if (stdout.trim()) {
            return NextResponse.json({ 
                success: true, 
                message: `Payload stored securely. Pipeline for ${uploadType} is already executing.`
            });
        }
    } catch {}

    const command = uploadType === 'tender' 
        ? `uv run python tender_parser.py --file uploads/tenders/${latestTenderFileName}`
        : 'uv run python onboarding_processor.py';

    console.log(`[Engine Init] Target Pipeline: ${command}`);

    exec(command, { 
        cwd: PROJECT_ROOT,
        env: { ...process.env, GEMINI_API_KEY: process.env.GOOGLE_API_KEY as string } 
    }, (error, stdout, stderr) => {
        if (error) console.error(`[Engine Exception]: ${error}`);
        else console.log(`[Engine Native Output]:\n${stdout}`);
    });

    return NextResponse.json({ 
        success: true, 
        message: `Node secured. Initiated Python Orchestrator.`
    });

  } catch (error) {
    console.error('[Vault API] Execution Failure:', error);
    return NextResponse.json({ error: 'Failed to negotiate pipeline integration.' }, { status: 500 });
  }
}
