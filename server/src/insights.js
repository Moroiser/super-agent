export function insightsSnapshot(c) {
  const summary = c.get(
    `SELECT
       COUNT(*) events_7d,
       SUM(CASE WHEN datetime(created_at)>=datetime('now','-1 day') THEN 1 ELSE 0 END) events_24h,
       COUNT(DISTINCT CASE WHEN datetime(created_at)>=datetime('now','-7 days') THEN user_id END) active_users_7d,
       COUNT(DISTINCT CASE WHEN datetime(created_at)>=datetime('now','-1 day') THEN user_id END) active_users_24h,
       SUM(CASE WHEN action='search.submit' AND datetime(created_at)>=datetime('now','-7 days') THEN 1 ELSE 0 END) searches_7d,
       SUM(CASE WHEN action='search.no_result' AND datetime(created_at)>=datetime('now','-7 days') THEN 1 ELSE 0 END) no_result_7d,
       SUM(CASE WHEN action='project.open' AND datetime(created_at)>=datetime('now','-7 days') THEN 1 ELSE 0 END) project_opens_7d
     FROM interaction_events
     WHERE datetime(created_at)>=datetime('now','-7 days')`,
  ) || {};

  const topProjects = c.all(
    `SELECT entity_id id,COUNT(*) count
     FROM interaction_events
     WHERE action='project.open' AND datetime(created_at)>=datetime('now','-7 days')
     GROUP BY entity_id ORDER BY count DESC,entity_id LIMIT 10`,
  );

  const topSearches = c.all(
    `SELECT json_extract(metadata,'$.query') query,COUNT(*) count
     FROM interaction_events
     WHERE action='search.submit'
       AND datetime(created_at)>=datetime('now','-7 days')
       AND json_extract(metadata,'$.query') IS NOT NULL
     GROUP BY query ORDER BY count DESC,query LIMIT 12`,
  );

  const noResultQueries = c.all(
    `SELECT json_extract(metadata,'$.query') query,COUNT(*) count
     FROM interaction_events
     WHERE action='search.no_result'
       AND datetime(created_at)>=datetime('now','-7 days')
       AND json_extract(metadata,'$.query') IS NOT NULL
     GROUP BY query ORDER BY count DESC,query LIMIT 12`,
  );

  const searches = Number(summary.searches_7d) || 0;
  const noResults = Number(summary.no_result_7d) || 0;
  return {
    generated_at: new Date().toISOString(),
    summary: {
      events_24h: Number(summary.events_24h) || 0,
      events_7d: Number(summary.events_7d) || 0,
      active_users_24h: Number(summary.active_users_24h) || 0,
      active_users_7d: Number(summary.active_users_7d) || 0,
      searches_7d: searches,
      no_result_7d: noResults,
      no_result_rate_7d: searches ? noResults / searches : 0,
      project_opens_7d: Number(summary.project_opens_7d) || 0,
    },
    top_projects_7d: topProjects,
    top_searches_7d: topSearches,
    no_result_queries_7d: noResultQueries,
  };
}
