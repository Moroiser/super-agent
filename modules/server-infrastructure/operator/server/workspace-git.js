/** True when `git cherry <upstream> <branch>` reports at least one patch absent upstream. */
export function hasUnintegratedPatches(output) {
  return String(output || '')
    .split(/\r?\n/)
    .some((line) => line.trimStart().startsWith('+ '));
}
