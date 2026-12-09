import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Simple bounded in-memory cache
const cache = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes
const MAX_CACHE_ENTRIES = 100;

const ALLOWED_DAYS = new Set(['1', '7', '14', '30', '90', '180', '365', 'max']);
const ALLOWED_INTERVALS = new Set(['hourly', 'daily']);
const COIN_ID_REGEX = /^[a-z0-9-]{1,64}$/;

function setCache(key: string, data: unknown) {
    const now = Date.now();
    if (cache.size >= MAX_CACHE_ENTRIES) {
        for (const [k, v] of cache.entries()) {
            if (now - v.timestamp >= CACHE_TTL) {
                cache.delete(k);
            }
        }
        if (cache.size >= MAX_CACHE_ENTRIES) {
            const oldestKey = cache.keys().next().value;
            if (oldestKey) cache.delete(oldestKey);
        }
    }
    cache.set(key, { data, timestamp: now });
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type'); // 'gold-latest', 'btc-latest', or 'history'
    const id = searchParams.get('id'); // coin id
    const days = searchParams.get('days');
    const interval = searchParams.get('interval');

    if (!type) {
        return new NextResponse('Missing type parameter', { status: 400 });
    }

    let url = '';
    if (type === 'gold-latest') {
        url = 'https://api.chnwt.dev/thai-gold-api/latest';
    } else if (type === 'btc-latest') {
        url = 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=thb,usd&include_24hr_change=true';
    } else if (type === 'history' && id) {
        if (!COIN_ID_REGEX.test(id)) {
            return new NextResponse('Invalid coin id', { status: 400 });
        }
        const safeDays = days && ALLOWED_DAYS.has(days) ? days : '30';
        const safeInterval = interval && ALLOWED_INTERVALS.has(interval) ? interval : 'daily';

        if (id === 'bitcoin') {
            const binanceInterval = safeDays === '1' ? '1h' : (safeDays === '30' ? '1d' : '1w');
            const binanceLimit = safeDays === '1' ? '24' : (safeDays === '30' ? '30' : '52');
            url = `https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=${binanceInterval}&limit=${binanceLimit}`;
        } else if (id === 'pax-gold') {
            const binanceInterval = safeDays === '1' ? '1h' : (safeDays === '30' ? '1d' : '1w');
            const binanceLimit = safeDays === '1' ? '24' : (safeDays === '30' ? '30' : '52');
            url = `https://api.binance.com/api/v3/klines?symbol=PAXGUSDT&interval=${binanceInterval}&limit=${binanceLimit}`;
        } else {
            const params = new URLSearchParams({
                vs_currency: 'usd',
                days: safeDays,
                interval: safeInterval,
            });
            url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(id)}/market_chart?${params.toString()}`;
        }
    }

    if (!url) {
        return new NextResponse('Invalid parameters', { status: 400 });
    }

    // Check cache
    const cacheKey = url;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
        return NextResponse.json(cached.data);
    }

    try {
        const response = await fetch(url, {
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'HipslothApp/1.0',
            },
            signal: AbortSignal.timeout(10_000),
        });

        if (!response.ok) {
            return new NextResponse('Failed to fetch market data', { status: response.status });
        }

        const data = await response.json();

        // If it's binance data, transform it to CoinGecko-like format for the component
        let transformedData = data;
        if (url.includes('binance.com') && Array.isArray(data)) {
            transformedData = {
                prices: data.map((d: any) => [d[0], parseFloat(d[4])]), // [timestamp, closePrice]
            };
        }

        setCache(cacheKey, transformedData);

        return NextResponse.json(transformedData);
    } catch (error) {
        console.error('Market Proxy error:', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
