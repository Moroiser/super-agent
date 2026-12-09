// Minimal fictional Field Pack illustrating the Super Agent Field Pack contract.
// Real domain packs (sources, taxonomies, prompts, and upstream instance URLs)
// live in each deployer's own Instance Profile or private field pack directory.
export const EXAMPLE_LABEL = "Example";
export const EXAMPLE_HOT_LABEL = "EXAMPLE HOT";

export const EXAMPLE_VERTICAL = Object.freeze({
  id: "example",
  label: EXAMPLE_LABEL,
  shortLabel: "Example",
  description: "Minimal fictional Field Pack demonstrating directory and optional native HOT wiring.",
  taxonomy: null,
  enabled: true,
  modules: [
    {
      id: "applications",
      sectionKey: "examplePlaza",
      label: EXAMPLE_LABEL + " Directory",
      shortLabel: "Directory",
      path: "/example-plaza",
      area: "examplePlaza",
      view: "directory",
      directoryMode: "grouped",
      cardLayout: "uniform-grid",
      groups: [
        ["all", "All"],
        ["tools", "Tools"],
        ["references", "References"],
      ],
      description: "Sample grouped directory slot provided by the Example Field Pack.",
    },
    {
      id: "news",
      sectionKey: "exampleNews",
      label: EXAMPLE_HOT_LABEL,
      shortLabel: "HOT",
      path: "/example-hot",
      nativeHotPath: "/",
      view: "news",
      description: "Optional native intelligence engine slot bound via SUPER_AGENT_HOT_EXAMPLE_PUBLIC_ORIGIN.",
    },
    {
      id: "control",
      sectionKey: "exampleControl",
      label: EXAMPLE_LABEL + " Control",
      shortLabel: "Control",
      path: "/example-control",
      adminScope: "example",
      view: "hot-control",
      adminOnly: true,
    },
    {
      id: "admin",
      sectionKey: "exampleAdmin",
      label: EXAMPLE_HOT_LABEL + " Admin",
      shortLabel: "HOT Admin",
      path: "/example-admin",
      nativeHotPath: "/admin",
      adminScope: "example",
      view: "admin",
      adminOnly: true,
    },
  ],
});
