#!/bin/bash
set -e
npm install
echo "no" | npm run db:push -- --force
