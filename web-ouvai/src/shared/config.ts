// Configuração pública lida de public/ouvai/config.js (window.OUVAI_CONFIG). Nada aqui é segredo:
// a segurança está nas regras do Firestore e nas funções do servidor.
export interface OuvaiConfig {
  firebase: { apiKey: string; authDomain: string; projectId: string; appId: string };
  functionsRegion: string;
  castNamespace: string;
  joinUrl: string;
  /** Chave do site reCAPTCHA Enterprise para o App Check (opcional; sem ela as páginas não enviam atestado). */
  appCheckSiteKey?: string;
}

declare global {
  interface Window { OUVAI_CONFIG?: OuvaiConfig }
}

export function readConfig(): OuvaiConfig | null {
  const c = window.OUVAI_CONFIG;
  if (!c || !c.firebase || !c.firebase.apiKey || !c.firebase.projectId) return null;
  return c;
}

/** Só em localhost: ?emu=1 liga aos emuladores do Firebase (testes automáticos). */
export function emulatorHost(): string | null {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  return local && new URLSearchParams(location.search).get('emu') === '1' ? '127.0.0.1' : null;
}
