/** Contrato de la API, compartido con el frontend. Sin dependencias de Node. */

export type ErrorCode =
	| 'URL_INVALIDA'
	| 'DESTINO_BLOQUEADO'
	| 'DNS_ERROR'
	| 'TIEMPO_AGOTADO'
	| 'DEMASIADAS_REDIRECCIONES'
	| 'TLS_ERROR'
	| 'LIMITE_ALCANZADO'
	| 'CONEXION_FALLIDA'
	| 'RESPUESTA_INVALIDA'
	| 'METODO_NO_PERMITIDO'
	| 'TIPO_NO_ADMITIDO'
	| 'CUERPO_DEMASIADO_GRANDE'
	| 'ORIGEN_NO_PERMITIDO'
	| 'ERROR_INTERNO';

export interface Redirect {
	/** URL que respondió con la redirección. */
	url: string;
	status: number;
}

export interface TlsInfo {
	protocol: string | null;
	issuer: string | null;
	/** Fechas en ISO 8601. */
	validFrom: string | null;
	validTo: string | null;
	subjectAltNames: string[];
}

export interface FetchHeadersResponse {
	finalUrl: string;
	redirects: Redirect[];
	status: number;
	httpVersion: string;
	headers: [string, string][];
	tls: TlsInfo | null;
	timingMs: number;
}

export interface FetchHeadersError {
	error: { code: ErrorCode; message: string };
}

/** Error con código propio y mensaje en español apto para el usuario. */
export class FetchError extends Error {
	readonly code: ErrorCode;
	constructor(code: ErrorCode, message: string) {
		super(message);
		this.name = 'FetchError';
		this.code = code;
	}
}
