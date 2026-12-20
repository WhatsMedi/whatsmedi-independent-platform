# WhatsMedi sealed Windows recovery archive

This branch is independent of the runtime source. Do not merge it into a production branch. It preserves 6,131 original versions and a private source index from the Windows recovery inventory. It does not back up production Supabase records, the entire computer or any unscanned work.

## Restore on a different computer

1. Download this entire branch, including all 11 parts, and extract it to a private location. Use the original recovery key file from the owner's private Google Drive. Keep it outside the repository.
2. With Node.js 20 or newer, from this directory run `node portable/restore.cjs /path/to/key.txt --verify` to authenticate all parts without writing plaintext.
3. For recovery replace `--verify` with a new folder path on encrypted storage. The output contains sensitive files. Do not publish, auto-run or bulk-import them.
4. Look up a file in index.json under sources. Each original file is named for its Git blob ID. The verified map records SHA-256 values. Historical paths are references only. No administrator rights, Windows profile, package installation, cloud services or database credentials are required for offline decryption after downloading the branch and key.

Each part uses AES-256-GCM with a separate random 12-byte nonce, a 16-byte tag and authenticated part number. The restore utility checks every file's SHA-256 and Git blob ID. Preserve the key separately. This backup cannot be decrypted if the key is lost.

The screened catalog and application history are in the recovery/windows-20261218 branch of this repository at commit 0be77cf765cb522f214753e84a4f0e8b70b8dc44.
