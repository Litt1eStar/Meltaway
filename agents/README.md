# Agents

| Role | Job | Who |
|---|---|---|
| Owner | Decides direction, approves feel and looks, passes gates | The user |
| Planner | Keeps the design and plan correct | Claude |
| Implementer | Builds one task at a time from the plan | Claude |
| Reviewer | Checks finished work against the design before a gate | Claude |

## Adding another agent

1. Change the "Who" column above.
2. If the role needs its own instructions, add `agents/<role>.md`.
3. If its tool does not read `AGENTS.md` by itself, add a small file that points to it, as `CLAUDE.md` does.

## Working together

- One agent per task. Write the agent's name next to the task in the plan before starting.
- Two agents never edit the same module at the same time. Module boundaries are in section 5.1 of the design.
- When handing over, commit, tick what is verified, and write any open problem under the task.
