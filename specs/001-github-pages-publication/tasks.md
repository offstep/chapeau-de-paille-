# Tasks: Reliable GitHub Pages publication

- [x] T001 Inspect the existing Spec Kit constitution and preserve its governance constraints.
- [x] T002 Inspect the failed public verification logs and identify the returned README title.
- [x] T003 Download and inspect the actual Pages artifact; confirm the city entrypoint is at archive root.
- [x] T004 Inspect deploy logs; confirm GitHub accepted the artifact and recorded the deployment SHA.
- [ ] T005 Inspect repository Pages configuration and determine whether source is Actions or branch-based.
- [ ] T006 Enumerate all repository workflows and identify any competing Pages publisher.
- [ ] T007 Inspect latest Pages deployment history and compare its SHA/artifact with the public response.
- [ ] T008 Implement the smallest evidence-backed correction to publishing configuration/workflow.
- [ ] T009 Add build-time artifact assertions and post-deploy HTML/asset smoke tests.
- [ ] T010 Run frontend tests, build, and workflow validation.
- [ ] T011 Trigger a production Pages deployment through an authorized Actions run.
- [ ] T012 Verify canonical URL HTML and assets; repeat with cache-busting and propagation check.
- [ ] T013 Run Spec Kit convergence and record final evidence and any remaining limitation.

## Dependencies

- T005–T007 must complete before T008.
- T008–T010 must complete before T011.
- T011 must complete before T012.
- T012 must pass before the feature can be marked complete.
