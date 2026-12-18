import { plainRemovals, removesServer, type Plan, type Snippet } from './plan';

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function iis(plan: Plan): Snippet {
	const removals = plainRemovals(plan);
	const lower = removals.map((n) => n.toLowerCase());
	const web: string[] = [];
	if (lower.includes('x-aspnet-version')) web.push('  <system.web>', '    <httpRuntime enableVersionHeader="false" />', '  </system.web>');
	const server = ['  <system.webServer>'];
	if (removesServer(plan)) server.push('    <security>', '      <requestFiltering removeServerHeader="true" />', '    </security>');
	server.push('    <httpProtocol>', '      <customHeaders>');
	for (const name of removals) server.push(`        <remove name="${escape(name)}" />`);
	for (const h of plan.headers) server.push(`        <remove name="${escape(h.name)}" />`, `        <add name="${escape(h.name)}" value="${escape(h.value)}" />`);
	server.push('      </customHeaders>', '    </httpProtocol>', '  </system.webServer>');
	const content = ['<?xml version="1.0" encoding="UTF-8"?>', '<configuration>', ...web, ...server, '</configuration>'].join('\n');
	const notes = ['Si ya tienes un web.config, copia solo las secciones que te falten: IIS da error 500 si una sección está repetida.'];
	if (removesServer(plan)) notes.push('removeServerHeader funciona desde IIS 10 (Windows Server 2016).');
	if (lower.includes('x-aspnet-version')) notes.push('Si ya tienes <httpRuntime>, añade enableVersionHeader="false" a ese elemento.');
	if (lower.includes('x-aspnetmvc-version')) notes.push('X-AspNetMvc-Version se quita en Global.asax: MvcHandler.DisableMvcResponseHeader = true;');
	return { label: 'IIS', filename: 'web.config', content: `${content}\n`, notes };
}
