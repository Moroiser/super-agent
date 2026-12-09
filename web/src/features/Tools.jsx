import React from "react";
import { defaultApplicationSection } from "../config/site";
import ProjectDirectory from "./ProjectDirectory";

export default function Tools() {
  return <ProjectDirectory area={defaultApplicationSection.key} />;
}
