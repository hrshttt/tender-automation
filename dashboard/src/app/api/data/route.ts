import { NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

// Define the absolute paths to the JSON files housed in the root directory (one level up from dashboard)
const PROJECT_ROOT = path.join(process.cwd(), '..');
const VERIFIED_PROFILE_PATH = path.join(PROJECT_ROOT, 'data', 'profiles', 'verified_client_profile.json');

export async function GET() {
  try {
    const [profileRaw] = await Promise.all([
      fs.readFile(VERIFIED_PROFILE_PATH, 'utf-8').catch((e) => {
          return null;
      })
    ]);

    const profile = profileRaw ? JSON.parse(profileRaw) : null;

    return NextResponse.json({ profile });
  } catch (error) {
    console.error('Error reading data:', error);
    return NextResponse.json({ error: 'Failed to read verification data' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    // Expected structure { "target": "profile" | "blueprint", "data": { ... } }
    const { target, data } = await request.json();

    if (!target || !data) {
      return NextResponse.json({ error: 'Missing target or data payload' }, { status: 400 });
    }

    let filePath = '';
    if (target === 'profile') {
        filePath = VERIFIED_PROFILE_PATH;
    } else if (target === 'blueprint') {
        return NextResponse.json({ error: 'Manual blueprint overrides are deprecated in the multi-tenant SaaS build.' }, { status: 400 });
    } else {
        return NextResponse.json({ error: 'Invalid target identifier' }, { status: 400 });
    }

    // Write the formatted JSON back to the root directory file natively
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8');

    return NextResponse.json({ success: true, message: `Updated ${target} successfully` });
  } catch (error) {
    console.error('Error writing data:', error);
    return NextResponse.json({ error: 'Failed to write verification data' }, { status: 500 });
  }
}
