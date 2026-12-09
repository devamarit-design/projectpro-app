import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_REDIRECTS = 3;

const ALLOWED_IMAGE_CONTENT_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/bmp',
    'image/x-icon',
    'image/vnd.microsoft.icon',
]);

function isAllowedImageUrl(urlString: string): URL | null {
    try {
        const target = new URL(urlString);
        if (target.protocol !== 'https:') return null;
        if (target.username || target.password) return null;

        const host = target.hostname.toLowerCase();
        const isAllowedHost =
            host === 'firebasestorage.googleapis.com' ||
            host === 'storage.googleapis.com' ||
            host.endsWith('.firebasestorage.app') ||
            host.endsWith('.appspot.com') ||
            host === 'lh3.googleusercontent.com' ||
            host === 'images.unsplash.com';

        return isAllowedHost ? target : null;
    } catch {
        return null;
    }
}

async function fetchWithValidatedRedirects(initialTarget: URL): Promise<Response> {
    let currentUrl = initialTarget;

    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
        const response = await fetch(currentUrl.toString(), {
            redirect: 'manual',
            signal: AbortSignal.timeout(10_000),
        });

        if (response.status >= 300 && response.status < 400) {
            const location = response.headers.get('location');
            if (!location || redirects === MAX_REDIRECTS) {
                throw new Error('Too many or invalid redirects');
            }
            const nextUrl = isAllowedImageUrl(new URL(location, currentUrl).toString());
            if (!nextUrl) {
                throw new Error('Redirect target is not allowed');
            }
            currentUrl = nextUrl;
            continue;
        }

        return response;
    }

    throw new Error('Too many redirects');
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const url = searchParams.get('url');

    if (!url) {
        return new NextResponse('Missing URL parameter', { status: 400 });
    }

    const target = isAllowedImageUrl(url);
    if (!target) {
        return NextResponse.json({ error: 'Image host or protocol is not allowed' }, { status: 400 });
    }

    try {
        const response = await fetchWithValidatedRedirects(target);

        if (!response.ok) {
            return new NextResponse('Failed to fetch image', { status: response.status });
        }

        const rawContentType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_IMAGE_CONTENT_TYPES.has(rawContentType)) {
            return NextResponse.json({ error: 'Remote resource is not a supported image type' }, { status: 415 });
        }

        const contentLength = Number(response.headers.get('Content-Length') || '0');
        if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
            return NextResponse.json({ error: 'Image exceeds maximum allowed size' }, { status: 413 });
        }

        const arrayBuffer = await response.arrayBuffer();
        if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
            return NextResponse.json({ error: 'Image exceeds maximum allowed size' }, { status: 413 });
        }

        return new NextResponse(arrayBuffer, {
            headers: {
                'Content-Type': rawContentType,
                'Cache-Control': 'public, max-age=3600',
                'X-Content-Type-Options': 'nosniff',
                'Content-Security-Policy': "default-src 'none'; sandbox",
            },
        });
    } catch (error) {
        console.error('Proxy error:', error);
        return new NextResponse('Failed to proxy image', { status: 502 });
    }
}
