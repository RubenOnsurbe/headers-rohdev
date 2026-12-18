/** Respuesta que se analiza, venga de la función o de lo que se ha pegado. */
export interface Header {
	name: string;
	value: string;
}

export interface ResponseContext {
	headers: readonly Header[];
	/** `false` si la respuesta llegó por HTTP sin cifrar. */
	https: boolean;
}

/** Todos los valores de una cabecera, en orden. Los nombres no distinguen mayúsculas. */
export function getAll(ctx: ResponseContext, name: string): string[] {
	const lower = name.toLowerCase();
	return ctx.headers.filter((h) => h.name.toLowerCase() === lower).map((h) => h.value.trim());
}

/** Valores unidos con comas, como los combina el navegador; `null` si no está. */
export function getJoined(ctx: ResponseContext, name: string): string | null {
	const all = getAll(ctx, name);
	return all.length ? all.join(', ') : null;
}
