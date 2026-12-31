/** This loan officer's own record on NMLS Consumer Access, the public license register. */
export function nmlsLookupUrl(nmlsId: string): string {
  return `https://www.nmlsconsumeraccess.org/EntityDetails.aspx/individual/${nmlsId}`;
}
