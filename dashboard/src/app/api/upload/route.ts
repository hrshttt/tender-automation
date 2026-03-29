import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';
import { exec } from 'child_process';
import util from 'util';

const execPromise = util.promisify(exec);
const PROJECT_ROOT = path.join(process.cwd(), '..');
const CLIENT_DOCS_DIR = path.join(PROJECT_ROOT, 'client_docs');

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    // Native FormData batched array unpacking
    const files = formData.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files received.' }, { status: 400 });
    }

    console.log(`[Vault API] Received Batch containing ${files.length} document(s).`);

    await fs.mkdir(CLIENT_DOCS_DIR, { recursive: true });

    // Stream and build every file in the batch
    for (const file of files) {
        if (typeof file === 'object' && 'name' in file) {
            const safeFilename = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '_');
            const filePath = path.join(CLIENT_DOCS_DIR, safeFilename);
            const arrayBuffer = await file.arrayBuffer();
            const buffer = Buffer.from(arrayBuffer);
            await fs.writeFile(filePath, buffer);
            console.log(`[Vault API] Securely stored: ${safeFilename}`);
        }
    }

    // Concurrency API Guard: Check if the AI is already working on previous massive batches
    try {
        const { stdout } = await execPromise('pgrep -f "python onboarding_processor.py"');
        if (stdout.trim()) {
            console.log('[Webier API Guard] Throttler engaged. Engine already running, dodging redundant invocation.');
            return NextResponse.json({ 
                success: true, 
                message: `Batch vaulted successfully. The Engine is already actively processing the queue.`
            });
        }
    } catch {
        // If pgrep returns 1 (no process found), execution throws into Catch block cleanly.
        // It means the engine is idle and ready for a cold start!
        console.log('[Webier API Guard] Engine is idle. Initiating Cold Start...');
    }

    const command = 'uv run python onboarding_processor.py';
    exec(command, { 
        cwd: PROJECT_ROOT,
        env: { ...process.env, GEMINI_API_KEY: process.env.GOOGLE_API_KEY as string } 
    }, (error, stdout, stderr) => {
        if (error) {
            console.error(`[Webier Engine Exception]: ${error}`);
            return;
        }
        console.log(`[Webier Engine Output]:\n${stdout}`);
    });

    return NextResponse.json({ 
        success: true, 
        message: `Batch vaulted. Webier Processor Engaged.`
    });

  } catch (error) {
    console.error('[Vault API] Execution Failure:', error);
    return NextResponse.json({ error: 'Failed to process file upload pipeline.' }, { status: 500 });
  }
}
