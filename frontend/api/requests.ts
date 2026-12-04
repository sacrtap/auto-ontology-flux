// SPDX-FileCopyrightText: Copyright (c) 2024-2026, NVIDIA CORPORATION & AFFILIATES.
// All rights reserved.
// SPDX-License-Identifier: Apache-2.0

import axios, { AxiosError, AxiosResponse } from 'axios';
import { ApiError, PageParams, ResponseWithError } from './types';
import { DEFAULT_LOCALE, LOCALE_COOKIE, type Locale } from '@/i18n/config';

// Query params accepted by `requests.get`. Numbers/booleans are serialised by
// axios at request time, so callers can pass them without stringifying first.
export type QueryParams = Record<string, string | number | boolean | string[] | undefined>;

/**
 * Query params for one page. Both are left out when they say nothing — the
 * backend defaults to the head of the list and, without a `limit`, to all of
 * it — which keeps an unpaged call's URL free of noise.
 */
export const pageQuery = ({ skip, limit }: PageParams = {}): QueryParams => ({
	...(skip ? { skip } : {}),
	...(limit != null ? { limit } : {}),
});

const isServer = typeof window === 'undefined';

const api = axios.create({
	baseURL: isServer ? `${process.env.PYTHON_API_URL ?? 'http://127.0.0.1:3001'}/api` : '/api',
	headers: {
		'Content-Type': 'application/json',
	},
});

const responseBody = <DataType>({ data }: AxiosResponse<DataType>): DataType => data;

const readCookie = (name: string): string | null => {
	if (typeof document === 'undefined') return null;
	const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
	return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
};

/**
 * The language an API call answers in.
 *
 * On the client the saved preference is authoritative, so the backend can
 * localize the `message` it adds to an error. Server-side calls pass it
 * explicitly; without one they stay English rather than guess a request
 * context.
 */
export const requestLocale = (locale?: Locale | string): string => {
	if (locale) return locale;
	if (typeof document !== 'undefined') {
		return readCookie(LOCALE_COOKIE) ?? document.documentElement.lang ?? DEFAULT_LOCALE;
	}
	return DEFAULT_LOCALE;
};

const extractServerMessage = (data: unknown): string | undefined => {
	if (data == null || typeof data !== 'object') return undefined;
	// `message` is the localized text FastAPI adds while keeping `detail`
	// stable; `detail` is FastAPI's default shape; `error` is what the Next
	// route handlers under app/api use. Prefer the localized one.
	const { detail, error, message } = data as {
		detail?: unknown;
		error?: unknown;
		message?: unknown;
	};
	if (typeof message === 'string' && message.trim()) return message;
	if (typeof detail === 'string') return detail;
	return typeof error === 'string' ? error : undefined;
};

const errorHandler = (err: AxiosError): ApiError => {
	return {
		message: (err.response != null && extractServerMessage(err.response.data)) || err.message,
		error: true,
	};
};

const errorHandlerBlob = async (err: AxiosError): Promise<ApiError> => {
	const data = err.response?.data;
	let message: string | undefined;
	if (data instanceof Blob) {
		try {
			message = extractServerMessage(JSON.parse(await data.text()));
		} catch {
			message = undefined;
		}
	} else {
		message = extractServerMessage(data);
	}
	return { message: message || err.message, error: true };
};

const normalizeQueryParams = (params: QueryParams): QueryParams => {
	const newParams: QueryParams = {};
	Object.entries(params).forEach(([paramKey, paramValue]) => {
		if (Array.isArray(paramValue)) {
			newParams[paramKey] = paramValue.toString();
		} else {
			newParams[paramKey] = paramValue;
		}
	});
	return newParams;
};

export const requests = {
	get: <OutputType>(
		url: string,
		params: QueryParams = {},
		abortController?: AbortController,
		locale?: Locale | string,
	) => {
		return api
			.get<OutputType>(url, {
				params: normalizeQueryParams(params),
				headers: { 'Accept-Language': requestLocale(locale) },
				signal: abortController?.signal,
			})
			.then(responseBody)
			.catch(errorHandler) as Promise<ResponseWithError<OutputType>>;
	},

	post: <OutputType>(
		url: string,
		data: unknown = {},
		abortController?: AbortController,
		locale?: Locale | string,
	) => {
		return api
			.post<OutputType>(url, data, {
				headers: { 'Accept-Language': requestLocale(locale) },
				signal: abortController?.signal,
			})
			.then(responseBody)
			.catch(errorHandler) as Promise<ResponseWithError<OutputType>>;
	},

	put: <OutputType>(
		url: string,
		data: unknown = {},
		abortController?: AbortController,
		locale?: Locale | string,
	) => {
		return api
			.put<OutputType>(url, data, {
				headers: { 'Accept-Language': requestLocale(locale) },
				signal: abortController?.signal,
			})
			.then(responseBody)
			.catch(errorHandler) as Promise<ResponseWithError<OutputType>>;
	},

	/** Like `post`, but for endpoints that respond with a file (e.g. a YAML export) rather than JSON. */
	postBlob: (
		url: string,
		data: unknown = {},
		abortController?: AbortController,
		locale?: Locale | string,
	) => {
		return api
			.post<Blob>(url, data, {
				responseType: 'blob',
				headers: { 'Accept-Language': requestLocale(locale) },
				signal: abortController?.signal,
			})
			.then((res: AxiosResponse<Blob>): { blob: Blob } => ({ blob: res.data }))
			.catch(errorHandlerBlob) as Promise<ResponseWithError<{ blob: Blob }>>;
	},

	/** Like `post`, but sends `FormData` (multipart) instead of a JSON body. */
	postForm: <OutputType>(
		url: string,
		formData: FormData,
		params: QueryParams = {},
		abortController?: AbortController,
		locale?: Locale | string,
	) => {
		return api
			.post<OutputType>(url, formData, {
				params: normalizeQueryParams(params),
				// Let axios/the browser compute the multipart boundary instead of
				// using the instance's default JSON content type.
				headers: {
					'Content-Type': undefined,
					'Accept-Language': requestLocale(locale),
				},
				signal: abortController?.signal,
			})
			.then(responseBody)
			.catch(errorHandler) as Promise<ResponseWithError<OutputType>>;
	},

	patch: <OutputType>(
		url: string,
		body: Record<string, unknown> = {},
		locale?: Locale | string,
	) => {
		return api
			.patch<OutputType>(url, body, {
				headers: { 'Accept-Language': requestLocale(locale) },
			})
			.then(responseBody)
			.catch(errorHandler) as Promise<ResponseWithError<OutputType>>;
	},

	delete: <OutputType>(
		url: string,
		abortController?: AbortController,
		locale?: Locale | string,
	) => {
		return api
			.delete<OutputType>(url, {
				headers: { 'Accept-Language': requestLocale(locale) },
				signal: abortController?.signal,
			})
			.then(responseBody)
			.catch(errorHandler) as Promise<ResponseWithError<OutputType>>;
	},
};
