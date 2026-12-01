// Une invitation n'est supprimable que si personne ne l'a utilisée :
// une invitation utilisée porte l'accès bêta d'un client.
export function canDeleteInvite(row) {
  return Boolean(row) && row.status !== 'active' && !row.used_at && !row.email;
}
