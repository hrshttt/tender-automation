import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const STATUS_FILE = path.join(process.cwd(), '..', 'data', 'status.json');

export async function GET() {
    try {
        const data = await fs.readFile(STATUS_FILE, 'utf-8');
        return NextResponse.json(JSON.parse(data));
    } catch {
        return NextResponse.json({ status: 'Idle', message: 'Engine offline or not initialized' });
    }
}
