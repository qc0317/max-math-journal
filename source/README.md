# Local V3 implementation source

This directory backs up the local implementation. It is not a new GitHub Pages deployment.

Included: the candidate Python service and modules, its browser interface, and its two Python service dependencies. The source manifest binds exact file bytes. The existing public site under `docs/` and its deployment workflow are unchanged.

Excluded: question catalogs and layout data, preset/exam definitions, original scans, answer and learning records, user profiles, SQLite state, server keys, credentials, private asset maps, and local QA accounts. These must be provisioned privately by the existing local build and runtime workflow. This checkout alone cannot reproduce a populated learning site.

The candidate uses a Python HTTP service and persistent SQLite state. GitHub Pages serves static files and does not run this backend. Do not point the interface at a public endpoint or publish personal data to make this backup appear live. Hosting, HTTPS, private persistence, backup/restore, and account/record/share isolation require their separate deployment acceptance.

The school-paper upload flow records private receipts for manual processing; receipt is not automatic recognition, grading, analysis, or completed learning.

Four export adaptations remove workstation paths and prefilled/implicit primary-account identity. The local DEV files are unchanged. Export checks cover syntax, imports, unchanged request-handler authorization, directory boundaries, explicit initialization configuration, and failure before state creation. They do not certify production hosting.

To initialize a separately provisioned private installation, the operator must explicitly set `SHIJI_PRIMARY_USERNAME`, `SHIJI_PRIMARY_DISPLAY_NAME`, `SHIJI_PRIMARY_LEARNER_ID`, `SHIJI_PRIMARY_EXPECTED_ATTEMPTS`, and `SHIJI_PRIMARY_EXPECTED_PAPERS` from its approved private initialization package. Password input still uses standard input. Existing databases use their stored identity. One persisted private-visibility discriminator remains for compatibility with existing registries; it is not a login default.
