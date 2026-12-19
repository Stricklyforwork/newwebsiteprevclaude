// Run with: node --test tests/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clockPct, computeDeal, nextStep, parsePrize, type ClockOffer } from '../src/lib/deal.ts'

const smooth: ClockOffer = { id: 'c1', heading: 'Launch price ends in', minutes: 60, mode: 'smooth', startPct: 30, endPct: 0, schedule: [] }
const steps: ClockOffer = { ...smooth, mode: 'steps', schedule: [30, 20, 15, 10], endPct: 0 }

test('smooth clock drops from start to end', () => {
  assert.equal(clockPct(smooth, 1), 30)
  assert.equal(clockPct(smooth, 0.5), 15)
  assert.equal(clockPct(smooth, 0), 0)
})

test('step clock holds each step, then the end discount', () => {
  assert.equal(clockPct(steps, 1), 30)
  assert.equal(clockPct(steps, 0.7), 20)
  assert.equal(clockPct(steps, 0.4), 15)
  assert.equal(clockPct(steps, 0.1), 10)
  assert.equal(clockPct(steps, 0), 0)
  assert.deepEqual(nextStep(steps, 0.9), { atFrac: 0.75, pct: 20 })
})

test('fixed clock holds until the end', () => {
  const fixed: ClockOffer = { ...smooth, mode: 'fixed', startPct: 15 }
  assert.equal(clockPct(fixed, 0.01), 15)
  assert.equal(clockPct(fixed, 0), 0)
})

test('prizes parse into percent, dollars and gifts', () => {
  assert.deepEqual(parsePrize('10% off'), { kind: 'pct', pct: 10 })
  assert.deepEqual(parsePrize('$100 off'), { kind: 'usd', amount: 100 })
  assert.deepEqual(parsePrize('Free logo ($350)'), { kind: 'gift', name: 'logo', value: 350 })
  assert.deepEqual(parsePrize('Free SEO audit'), { kind: 'gift', name: 'SEO audit', value: undefined })
  assert.deepEqual(parsePrize('A high five'), { kind: 'other' })
})

test('coupons add up but never pass the floor', () => {
  const r = computeDeal({
    price: 2000,
    rules: { maxPct: 30 },
    clock: { offer: smooth, frac: 1 },
    claimed: [{ componentId: 'd1', label: 'LAUNCH15', pct: 15 }],
  })
  assert.equal(r.floor, 1400)
  assert.equal(r.off, 600)
  assert.equal(r.capped, true)
  assert.equal(r.coupons[0].off, 600)
  assert.equal(r.coupons.length, 1)
})

test('comeback bonus restores the guarantee once the clock drops below it', () => {
  const r = computeDeal({ price: 2000, rules: { maxPct: 30, guaranteePct: 15 }, clock: { offer: smooth, frac: 0.2 } })
  assert.equal(r.bonusDue, true)
  assert.equal(r.coupons[0].kind, 'bonus')
  assert.equal(r.off, 300)
  const above = computeDeal({ price: 2000, rules: { maxPct: 30, guaranteePct: 15 }, clock: { offer: smooth, frac: 0.8 } })
  assert.equal(above.bonusDue, false)
  assert.equal(above.off, 480)
})

test('one game prize counts unless stacking is on', () => {
  const prizes = [{ componentId: 'w', text: '10% off' }, { componentId: 's', text: '$100 off' }]
  assert.equal(computeDeal({ price: 2000, rules: { maxPct: 30 }, prizes }).off, 200)
  assert.equal(computeDeal({ price: 2000, rules: { maxPct: 30, stackGames: true }, prizes }).off, 300)
})

test('gift prizes take their value from a matching add-on', () => {
  const r = computeDeal({ price: 2000, rules: { maxPct: 30 }, prizes: [{ componentId: 'w', text: 'Free logo' }], addons: [{ id: 'a1', name: 'Logo design', price: 350, billing: 'one_time' }] })
  assert.deepEqual(r.gifts, [{ id: 'prize:w', label: 'Logo design', value: 350, addonId: 'a1' }])
  assert.equal(r.off, 0)
})

test('a locked price keeps its coupons', () => {
  const r = computeDeal({ price: 2000, rules: { maxPct: 30 }, clock: { offer: smooth, frac: 0 }, locked: { coupons: [{ id: 'clock:c1', kind: 'countdown', label: 'Launch price', pct: 22.5, badge: 'Live' }], gifts: [] } })
  assert.equal(r.off, 450)
  assert.equal(r.coupons[0].badge, 'Locked')
})

test('a package low price is the floor, and replaces the rules percent', () => {
  const r = computeDeal({ price: 2400, low: 1800, rules: { maxPct: 40 }, clock: { offer: smooth, frac: 1 }, claimed: [{ componentId: 'd', label: 'Code', pct: 15 }] })
  // 30% + 15% would be $1,080 off. The low price allows $600.
  assert.equal(r.floor, 1800)
  assert.equal(r.off, 600)
  assert.equal(r.maxPct, 25)
  assert.equal(r.capped, true)
})

test('a low price at or above the price is ignored', () => {
  const r = computeDeal({ price: 2000, low: 2500, rules: { maxPct: 10 }, claimed: [{ componentId: 'd', label: 'Code', pct: 15 }] })
  assert.equal(r.off, 200)
  assert.equal(r.floor, 1800)
})
