import { apiBase } from './config';

interface Options {
    token?: string;
    body?: object;
    signal?: AbortSignal;
}

export class ApiError extends Error {
    constructor(message: string, public readonly status: number, public readonly code?: string) {
        super(message);
        this.name = 'ApiError';
    }
}

export function errorMessage(error: unknown) {
    return error instanceof ApiError ? error.message : 'عملیات انجام نشد. دوباره تلاش کنید.';
}

export async function request<T>(path: string, { token, body, signal }: Options = {}): Promise<T> {
    if (!apiBase) throw new ApiError('آدرس API پیام‌رسان تنظیم نشده است.', 0);

    let response: Response;
    try {
        response = await fetch(apiBase.replace(/\/+$/, '') + path, {
            method: body === undefined ? 'GET' : 'POST',
            headers: {
                Accept: 'application/json',
                ...(body !== undefined && { 'Content-Type': 'application/json' }),
                ...(token && { Authorization: 'Bearer ' + token }),
            },
            credentials: 'omit',
            redirect: 'error',
            cache: 'no-store',
            signal: signal
                ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
                : AbortSignal.timeout(15_000),
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch (error) {
        if (signal?.aborted) throw error;
        throw new ApiError('ارتباط با API پیام‌رسان برقرار نشد.', 0);
    }

    const envelope = await response.json().catch(() => null);
    if (response.ok && envelope?.success === true) return envelope.data as T;
    if (envelope?.success === false && typeof envelope.message === 'string') {
        throw new ApiError(envelope.message, response.status, envelope.code);
    }
    const message = response.status === 404 || !envelope
        ? 'نشانی API پیام‌رسان یا انتشار سرویس را بررسی کنید.'
        : 'پاسخ API پیام‌رسان معتبر نیست.';
    throw new ApiError(message, response.status);
}

export type SessionRequest = <T>(path: string, options?: Omit<Options, 'token'>) => Promise<T>;

export function pagePath(path: string, before?: string | null) {
    return before ? path + '?' + new URLSearchParams({ before }) : path;
}
