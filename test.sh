#!/usr/bin/env bash
set -euo pipefail

echo "=== lookupSpell (by name) ==="
ntn workers exec lookupSpell --local -d '{"name":"fireball","level":null,"school":null}'

echo ""
echo "=== lookupSpell (cantrips) ==="
ntn workers exec lookupSpell --local -d '{"name":null,"level":0,"school":null}'

echo ""
echo "=== lookupMonster (by name) ==="
ntn workers exec lookupMonster --local -d '{"name":"adult-red-dragon","challengeRating":null}'

echo ""
echo "=== lookupMonster (by CR) ==="
ntn workers exec lookupMonster --local -d '{"name":null,"challengeRating":1}'

echo ""
echo "=== lookupClass (with level + spells) ==="
ntn workers exec lookupClass --local -d '{"name":"wizard","level":3,"showSpells":true,"showFeatures":null,"showMulticlassing":null}'

echo ""
echo "=== lookupClass (features + multiclassing) ==="
ntn workers exec lookupClass --local -d '{"name":"fighter","level":null,"showSpells":null,"showFeatures":true,"showMulticlassing":true}'

echo ""
echo "=== lookupRace ==="
ntn workers exec lookupRace --local -d '{"name":"elf"}'

echo ""
echo "=== lookupBackground (by name) ==="
ntn workers exec lookupBackground --local -d '{"name":"acolyte"}'

echo ""
echo "=== lookupBackground (list all) ==="
ntn workers exec lookupBackground --local -d '{"name":null}'

echo ""
echo "=== lookupSubclass (with levels) ==="
ntn workers exec lookupSubclass --local -d '{"name":"evocation","showLevels":true}'

echo ""
echo "=== lookupSubclass (basic) ==="
ntn workers exec lookupSubclass --local -d '{"name":"champion","showLevels":null}'

echo ""
echo "=== lookupEquipment (mundane) ==="
ntn workers exec lookupEquipment --local -d '{"name":"longsword","category":null,"magicItem":null}'

echo ""
echo "=== lookupEquipment (magic item) ==="
ntn workers exec lookupEquipment --local -d '{"name":"bag-of-holding","category":null,"magicItem":true}'

echo ""
echo "=== lookupRule (condition) ==="
ntn workers exec lookupRule --local -d '{"topic":"stunned","category":"condition"}'

echo ""
echo "=== lookupFeature ==="
ntn workers exec lookupFeature --local -d '{"name":"action-surge-1-use","type":null}'

echo ""
echo "All tests passed!"
