// Skills catalog.
// skillCatalog(resolvedSkillIds) resolves an agent's requested skill IDs to
// skill implementations. No skills are committed yet — return [] so the
// runtime degrades gracefully until skills are added.
export async function skillCatalog(requested: string[] = []): Promise<unknown[]> {
  return [];
}
