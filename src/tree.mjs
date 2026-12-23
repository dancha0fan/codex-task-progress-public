export function descendants(rootId, agents) {
  if (rootId == null || !Array.isArray(agents)) return [];

  const nodes = new Map();
  for (const agent of agents) {
    if (agent === null || typeof agent !== "object" || agent.id == null) continue;
    if (!nodes.has(agent.id)) nodes.set(agent.id, agent);
  }

  const childrenByParent = new Map();
  for (const agent of nodes.values()) {
    const siblings = childrenByParent.get(agent.parentId);
    if (siblings) siblings.push(agent);
    else childrenByParent.set(agent.parentId, [agent]);
  }

  const result = [];
  const visited = new Set([rootId]);
  const stack = [];
  const rootChildren = childrenByParent.get(rootId);
  if (rootChildren) {
    for (let index = rootChildren.length - 1; index >= 0; index -= 1) {
      stack.push(rootChildren[index]);
    }
  }

  while (stack.length > 0) {
    const agent = stack.pop();
    if (visited.has(agent.id)) continue;
    visited.add(agent.id);
    result.push(agent);

    const children = childrenByParent.get(agent.id);
    if (children) {
      for (let index = children.length - 1; index >= 0; index -= 1) {
        stack.push(children[index]);
      }
    }
  }

  return result;
}
