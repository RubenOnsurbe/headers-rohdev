/**
 * Resolución DNS controlada: el nombre se resuelve una sola vez, aquí, y se comprueban
 * TODAS las direcciones. Si una sola no es pública, se rechaza el destino entero.
 * La conexión usa después la IP que devuelve esta función (ver `pinnedLookup`), así que
 * un DNS que cambie de respuesta entre la comprobación y la conexión no sirve de nada.
 */
import { lookup as dnsLookup } from 'node:dns/promises';
import type { LookupFunction } from 'node:net';
import { FetchError } from './types.js';
import { isPublicIp } from './validate-url.js';

export interface Address {
	address: string;
	family: 4 | 6;
}

export type Resolver = (hostname: string) => Promise<{ address: string; family: number }[]>;

const systemResolver: Resolver = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

const blocked = () => new FetchError('DESTINO_BLOQUEADO', 'Ese nombre apunta a una dirección privada o reservada: no se puede analizar desde Internet. Usa «Pegar cabeceras».');

export async function resolvePublic(hostname: string, isIp: boolean, resolver: Resolver = systemResolver): Promise<Address> {
	if (isIp) {
		if (!isPublicIp(hostname)) throw blocked();
		return { address: hostname, family: hostname.includes(':') ? 6 : 4 };
	}
	let addresses: { address: string; family: number }[];
	try {
		addresses = await resolver(hostname);
	} catch {
		throw new FetchError('DNS_ERROR', 'No hemos podido resolver ese nombre. Comprueba que está bien escrito y que el dominio existe.');
	}
	if (addresses.length === 0) throw new FetchError('DNS_ERROR', 'Ese nombre no tiene ninguna dirección IP.');
	if (!addresses.every((a) => isPublicIp(a.address))) throw blocked();
	// IPv4 primero: la plataforma no siempre tiene salida por IPv6.
	const chosen = addresses.find((a) => !a.address.includes(':')) ?? addresses[0];
	return { address: chosen.address, family: chosen.address.includes(':') ? 6 : 4 };
}

/** `lookup` para node:http(s) que siempre devuelve la IP ya validada, pregunten por lo que pregunten. */
export function pinnedLookup(pinned: Address): LookupFunction {
	return (_hostname, options, callback) => {
		if (options.all) callback(null, [{ address: pinned.address, family: pinned.family }]);
		else callback(null, pinned.address, pinned.family);
	};
}
