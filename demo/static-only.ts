// The public build has no session, storage or network adapter.
export const ledger=()=>null;
export const shopHeaders=()=>({});
export class Expired extends Error{}
export function request():never{throw Error('Demo cannot contact a shop server')}
export const InstallApp=()=>null;
