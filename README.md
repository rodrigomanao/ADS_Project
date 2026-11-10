# MetroIsJustABus

Automated Software Engineering project for an urban bus network.

- [Initial requirements and open questions](Documentation/Structure.md)
- [Feature specifications with Spec Kit](specs/README.md)
- [Using Spec Kit in this repository](Documentation/Como-usar-Spec-Kit.md)
- [CI pipeline and repository security (PL8)](Documentation/Pipeline.md)
- [Project prompt log](Documentation/Registo-de-Prompts.md)

## Run locally

Requires Docker. From the repository root:

```bash
make            # list the commands
make verify     # build and test core (mvnw verify), build both images, check /health
make up         # start core and web; web on http://localhost:3000, core on http://localhost:8080/health
make health     # check that both answer
make down       # stop them
```
