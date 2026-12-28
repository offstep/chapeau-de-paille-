export function canManageAccounts(identity) {
  return identity?.status === 'active' && ['admin', 'president'].includes(identity.role);
}

export function canManageAiGovernance(identity) {
  return identity?.status === 'active' && identity.role === 'president';
}
