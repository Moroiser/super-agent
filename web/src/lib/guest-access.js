// Reuse existing first-party project/section routes. No proxy, identity token,
// new account state or third-party integration is introduced for guest links.
export function guestAccessLinks(project, allProjects, sections, projectRoute) {
  if (!project || project.guestAccess || project.adminOnly) return [];
  const related = allProjects
    .filter(item => item.id !== project.id && item.area === project.area && item.guestAccess && !item.adminOnly)
    .map(item => ({ id: item.id, label: item.name, href: projectRoute(item) }))
    .filter(item => item.href)
    .slice(0, 2);
  if (related.length) return related;
  const section = sections[project.guestContinueSection] || sections[project.area];
  return section?.path ? [{ id: section.key, label: section.label, href: section.path }] : [];
}
