import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CampusMap, { CampusMapSvg } from './CampusMap';
import { loadLotSkeleton } from '../services/lotSkeleton';

const COORDINATES = {
  points: [[100, 100], [200, 100], [200, 200], [100, 200]],
  label: { x: 150, y: 150 }
};

const STUDENT_LOT = { id: 'lot-a', code: 'PA', permitType: 'Student', percentFull: 74, status: 'OK', coordinates: COORDINATES };
const STAFF_LOT = { id: 'lot-b', code: 'PB', permitType: 'Staff', percentFull: 30, status: 'OK', coordinates: COORDINATES };
const UPDATING_LOT = { id: 'lot-c', code: 'PC', permitType: 'Student', percentFull: null, status: 'UPDATING', coordinates: COORDINATES };
const UNMAPPED_LOT = { id: 'lot-d', code: 'PD', permitType: 'Student', percentFull: 50, status: 'OK' };

const renderMap = (lots, onSelectLot = () => {}) => {
  const { container } = render(<CampusMap lots={lots} onSelectLot={onSelectLot} />);
  return [...container.querySelectorAll('.map-lot-group')];
};

describe('CampusMap', () => {
  it('draws one clickable shape per lot that has coordinates', () => {
    const groups = renderMap([STUDENT_LOT, STAFF_LOT, UNMAPPED_LOT]);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.querySelector('text').textContent)).toEqual(['PA', 'PB']);
  });

  it('labels each lot with its code and percent full', () => {
    const [group] = renderMap([STUDENT_LOT]);
    const [code, status] = group.querySelectorAll('text');
    expect(code).toHaveTextContent('PA');
    expect(status).toHaveTextContent('74% Full');
    expect(group.querySelector('.lot-shape')).toHaveAttribute('points', '100,100 200,100 200,200 100,200');
  });

  it('fills lots with their permit color, or grey while updating', () => {
    const [student, staff, updating] = renderMap([STUDENT_LOT, STAFF_LOT, UPDATING_LOT]);
    expect(student.querySelector('.lot-shape')).toHaveAttribute('fill', '#16a34a');
    expect(staff.querySelector('.lot-shape')).toHaveAttribute('fill', '#eab308');
    expect(updating.querySelector('.lot-shape')).toHaveAttribute('fill', '#64748b');
    expect(updating.querySelectorAll('text')[1]).toHaveTextContent('Unavailable');
  });

  it('passes the lot to onSelectLot when its shape is clicked', async () => {
    const onSelectLot = vi.fn();
    const [, staff] = renderMap([STUDENT_LOT, STAFF_LOT], onSelectLot);
    await userEvent.click(staff);
    expect(onSelectLot).toHaveBeenCalledWith(STAFF_LOT);
  });
});

describe('CampusMap: heat zones', () => {
  const renderHeatMap = (lots) => {
    const { container } = render(<CampusMap lots={lots} onSelectLot={() => {}} showHeatZones />);
    return [...container.querySelectorAll('.map-lot-group')];
  };

  it('fills the lot in the heat zone color and keeps the permit color outline', () => {
    const [student, staff] = renderHeatMap([STUDENT_LOT, STAFF_LOT]);
    expect(student.querySelector('.lot-shape')).toHaveAttribute('fill', '#fb923c');
    expect(student.querySelector('.lot-shape')).toHaveAttribute('stroke', '#16a34a');
    expect(staff.querySelector('.lot-shape')).toHaveAttribute('fill', '#059669');
    expect(staff.querySelector('.lot-shape')).toHaveAttribute('stroke', '#eab308');
  });

  it('has no toggle unless onToggleHeatZones is passed', () => {
    render(<CampusMap lots={[STUDENT_LOT]} onSelectLot={() => {}} />);
    expect(screen.queryByRole('button', { name: /heat zones/i })).not.toBeInTheDocument();
  });

  it('shows a flame toggle in the panel header that reflects and flips the state', async () => {
    const onToggleHeatZones = vi.fn();
    const props = { lots: [STUDENT_LOT], onSelectLot: () => {}, onToggleHeatZones };
    const { rerender } = render(<CampusMap {...props} />);

    const off = screen.getByRole('button', { name: 'Show heat zones' });
    expect(off).toHaveAttribute('aria-pressed', 'false');
    expect(off.closest('.panel-header')).not.toBeNull();
    await userEvent.click(off);
    expect(onToggleHeatZones).toHaveBeenCalledTimes(1);

    rerender(<CampusMap {...props} showHeatZones />);
    const on = screen.getByRole('button', { name: 'Hide heat zones' });
    expect(on).toHaveAttribute('aria-pressed', 'true');
    expect(on).toHaveClass('active');
  });

  it('keeps the status text white', () => {
    const [student] = renderHeatMap([STUDENT_LOT]);
    expect(student.querySelectorAll('text')[1]).toHaveAttribute('fill', '#e2e8f0');
  });
});

describe('CampusMap: selection', () => {
  it('outlines the selected lot and dims the rest', () => {
    const { container } = render(
      <CampusMap lots={[STUDENT_LOT, STAFF_LOT]} onSelectLot={() => {}} selectedLotId="lot-b" />
    );
    const [student, staff] = container.querySelectorAll('.map-lot-group');
    expect(staff).toHaveClass('selected');
    expect(staff.querySelector('.lot-shape')).toHaveAttribute('stroke-width', '4');
    expect(student).not.toHaveClass('selected');
    expect(student.querySelector('.lot-shape')).toHaveAttribute('stroke-width', '2.4');
    expect(container.querySelector('svg')).toHaveClass('has-selection');
  });

  it('shows the whole map with nothing selected by default', () => {
    const { container } = render(<CampusMap lots={[STUDENT_LOT]} onSelectLot={() => {}} />);
    const svg = container.querySelector('svg');
    expect(svg).not.toHaveClass('has-selection');
    expect(svg).toHaveAttribute('viewBox', '0 0 1000 612');
    expect(container.querySelector('.map-lot-group.selected')).toBeNull();
  });
});

describe('CampusMapSvg', () => {
  it('uses a custom view box to zoom in', () => {
    const { container } = render(
      <CampusMapSvg lots={[STUDENT_LOT]} onSelectLot={() => {}} viewBox="50 50 300 150" />
    );
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '50 50 300 150');
  });

  it('passes the lot to onSelectLot when its shape is clicked', async () => {
    const onSelectLot = vi.fn();
    const { container } = render(<CampusMapSvg lots={[STUDENT_LOT]} onSelectLot={onSelectLot} />);
    await userEvent.click(container.querySelector('.map-lot-group'));
    expect(onSelectLot).toHaveBeenCalledWith(STUDENT_LOT);
  });
});

describe('CampusMap: lot skeletons', () => {
  // P20 has a skeleton in src/assets/lot-skeletons/; PA (above) does not.
  const P20_LOT = {
    id: 'lot-p20',
    code: 'P20',
    permitType: 'Student',
    percentFull: 40,
    status: 'OK',
    coordinates: { points: [[365, 71], [276, 71], [275, 15], [155, 15], [155, 101], [365, 101]], label: { x: 215, y: 58 } }
  };
  const viewBoxOf = (container) => container.querySelector('svg').getAttribute('viewBox');

  it('zooms in on a selected lot that has a skeleton and draws its stalls instead of the labels', async () => {
    const { container } = render(<CampusMap lots={[P20_LOT, STAFF_LOT]} onSelectLot={() => {}} selectedLotId="lot-p20" />);
    const skeleton = await waitFor(() => {
      const el = container.querySelector('.map-lot-group.selected .lot-skeleton');
      expect(el).not.toBeNull();
      return el;
    });
    expect(skeleton.querySelectorAll('.stall').length).toBeGreaterThan(0);
    expect(container.querySelector('.map-lot-group.selected text')).toBeNull();
    await waitFor(() => expect(viewBoxOf(container)).not.toBe('0 0 1000 612'));
    expect(container).toHaveTextContent('Showing the P20 layout');
  });

  it('fits the skeleton outline onto the lot polygon', async () => {
    const { container } = render(<CampusMap lots={[P20_LOT]} onSelectLot={() => {}} selectedLotId="lot-p20" />);
    const outline = await waitFor(() => {
      const el = container.querySelector('.lot-skeleton .lot-outline');
      expect(el).not.toBeNull();
      return el;
    });
    const points = outline.getAttribute('points').split(' ').map((p) => p.split(',').map(Number));
    expect(Math.min(...points.map(([x]) => x))).toBeCloseTo(155);
    expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(365);
    expect(Math.min(...points.map(([, y]) => y))).toBeCloseTo(15);
    expect(Math.max(...points.map(([, y]) => y))).toBeCloseTo(101);
  });

  it('keeps the whole map and the normal polygon for a selected lot without a skeleton', () => {
    const { container } = render(<CampusMap lots={[STUDENT_LOT]} onSelectLot={() => {}} selectedLotId="lot-a" />);
    expect(viewBoxOf(container)).toBe('0 0 1000 612');
    expect(container.querySelector('.lot-skeleton')).toBeNull();
    expect(container.querySelector('.map-lot-group.selected .lot-shape')).not.toBeNull();
  });

  it('leaves skeletons off the shared map unless asked (the mobile mini-map)', async () => {
    const { container } = render(<CampusMapSvg lots={[P20_LOT]} onSelectLot={() => {}} selectedLotId="lot-p20" />);
    await loadLotSkeleton('P20');
    expect(container.querySelector('.lot-skeleton')).toBeNull();
    expect(container.querySelector('.map-lot-group.selected .lot-shape')).not.toBeNull();
  });

  it('zooms back out when the lot is deselected', async () => {
    const { container, rerender } = render(<CampusMap lots={[P20_LOT]} onSelectLot={() => {}} selectedLotId="lot-p20" />);
    await waitFor(() => expect(viewBoxOf(container)).not.toBe('0 0 1000 612'));
    rerender(<CampusMap lots={[P20_LOT]} onSelectLot={() => {}} selectedLotId={null} />);
    await waitFor(() => expect(viewBoxOf(container)).toBe('0 0 1000 612'));
    expect(container.querySelector('.lot-skeleton')).toBeNull();
  });
});
