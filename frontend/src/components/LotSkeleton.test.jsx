import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import LotSkeleton from './LotSkeleton';

const BOX = [[0, 0], [10, 0], [10, 10], [0, 10]];
const stall = (spot, flags = {}) => ({ spot, points: BOX, skip: false, ada: false, loading: false, ...flags });

const skeleton = (markings = []) => ({
  outline: BOX,
  islands: [],
  noParking: [],
  aisles: [],
  arrows: [],
  entrances: [],
  markings,
  rows: [{
    id: 'zone1',
    spots: 4,
    stalls: [stall(0), stall(1, { skip: true }), stall(2, { ada: true }), stall(3, { loading: true })]
  }]
});

function stallClasses(container) {
  return [...container.querySelectorAll('.stall')].map((el) => el.getAttribute('class'));
}

describe('LotSkeleton', () => {
  it('marks skipped, ADA and loading stalls with their classes', () => {
    const { container } = render(<svg><LotSkeleton skeleton={skeleton()} outlineColor="green" stallColor="green" /></svg>);
    expect(stallClasses(container)).toEqual(['stall', 'stall skip', 'stall ada', 'stall loading']);
  });

  it('keeps the same stall classes on lots with painted stall lines', () => {
    const lines = [{ row: 'zone1', steps: [['M', 0, 0], ['L', 10, 0]] }];
    const { container } = render(<svg><LotSkeleton skeleton={skeleton(lines)} outlineColor="green" stallColor="green" /></svg>);
    expect(container.querySelector('.lot-skeleton').classList.contains('has-markings')).toBe(true);
    expect(stallClasses(container)).toEqual(['stall', 'stall skip', 'stall ada', 'stall loading']);
  });
});
