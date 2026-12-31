import * as THREE from 'three';
import { VEHICLES, TRAFFIC_KINDS } from '../core/config.js';
export function createVehicle(kind) { const c = VEHICLES[kind] || TRAFFIC_KINDS[kind] || TRAFFIC_KINDS.car; const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(c.wid, c.hgt * 0.8, c.len), new THREE.MeshStandardMaterial({ color: 0xb03020 })); m.position.y = c.hgt * 0.5; m.castShadow = true; g.add(m); return { object: g, anchors: { cab: new THREE.Vector3(0, c.hgt * 0.75, c.len * 0.35), exhaust: [new THREE.Vector3(0.3, 0.4, -c.len / 2)], headlights: [new THREE.Vector3(0, 0.9, c.len / 2)], tails: [new THREE.Vector3(0, 0.9, -c.len / 2)] }, update() {}, dispose() { m.geometry.dispose(); m.material.dispose(); } }; }

export function createAnimal() { return createVehicle('bike'); }
