import React from "react";
import { useResource } from "../lib/state";
import { route } from "../lib/api";
import { projects, kinds, portal } from "../config/site";
import { External, PageNav, PageShell, Status, Tabs } from "../components/ui";

const sourcedProjects = projects.filter((project) => project.source);
const sections = [
  ["overview", "概览"],
  ["projects", "项目来源"],
  ["versions", "版本与数据"],
];

export default function Sources({ tab = "overview" }) {
  const activeTab = sections.some(([id]) => id === tab) ? tab : "overview";

  return (
    <PageShell
      title="关于与来源"
      description="平台归属、项目上游、版本与数据责任边界。"
      className="sources-page"
    >
      <PageNav>
        <Tabs
          items={sections}
          value={activeTab}
          onChange={(value) => route("/sources?tab=" + value)}
          label="关于与来源选项"
        />
      </PageNav>
      {activeTab === "overview" ? (
        <SourcesOverview />
      ) : activeTab === "projects" ? (
        <SourcesProjects />
      ) : (
        <SourcesVersions />
      )}
    </PageShell>
  );
}

function SourcesOverview() {
  return (
    <section className="source-section" aria-label="平台与项目归属">
      <p>{portal.brand} 提供社区与在线工具；项目按实际来源标注归属。</p>
      <div className="source-kind-grid">
        <div><strong>系统项目</strong><p>由本站开发维护。</p></div>
        <div><strong>现成项目</strong><p>由原作者开发，本站提供入口。</p></div>
        <div><strong>官方服务</strong><p>由相应机构运行。</p></div>
      </div>
    </section>
  );
}

function SourcesProjects() {
  return (
    <section className="source-section" aria-label="项目来源">
      <div className="source-project-grid">
        {sourcedProjects.map((project) => (
          <article className="source-project" key={project.id}>
            <span className="source-kind">{kinds[project.kind]}</span>
            <h2>{project.name}</h2>
            <p>{project.author}</p>
            {project.dataScope && <small>数据：{project.dataScope}</small>}
            {project.reset && <small>重新开始：{project.reset}</small>}
            <External href={project.source}>
              {project.kind === "official" ? "官方入口" : "上游项目"}
            </External>
          </article>
        ))}
      </div>
    </section>
  );
}

function SourcesVersions() {
  const versions = useResource("/platform/deployment.json");

  return (
    <section className="source-section source-detail" aria-label="版本与数据">
      <p>工具数据以原项目说明为准；本站运行版本可在下方核对。</p>
      <Status {...versions} />
      <div className="source-version-list">
        {versions.data?.upstreams?.map((upstream) => (
          <div className="native-row" key={upstream.id}>
            <strong>{projects.find((project) => project.id === upstream.id)?.name || upstream.id}</strong>
            <code>{upstream.version || upstream.commit?.slice(0, 12)}</code>
            <div className="source-version-actions">
              <External href={upstream.repository}>上游源码</External>
              {upstream.source_archive && <a href={upstream.source_archive}>本站归档</a>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
