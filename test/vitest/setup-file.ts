// This file will be run before each test file
import { readFileSync } from 'node:fs';
import { loadCoreSync } from '@/model/core';

// Every test runs against the Rust core, as the app does.
loadCoreSync(readFileSync('src/wasm/rrq_core_bg.wasm'));
