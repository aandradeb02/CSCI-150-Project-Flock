import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, fireEvent, act } from '@testing-library/react';
import App from './App';
import { INITIAL_LOTS } from './mocks/mockData';

const TOTAL = INITIAL_LOTS.length;
const STUDENT_COUNT = INITIAL_LOTS.filter((lot) => lot.permitType === 'Student').length;
const STAFF_COUNT = INITIAL_LOTS.filter((lot) => lot.permitType === 'Staff').length;
const FIRST_LOT = INITIAL_LOTS[0];
const FIRST_STAFF_LOT = INITIAL_LOTS.find((lot) => lot.permitType === 'Staff');

// The app loads lots through timers (simulated latency and the 15s timeout),
// so these tests run on fake timers and use fireEvent, which is synchronous.
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

const renderApp = async () => {
  const view = render(<App />);
  await advance(200); // let the initial load finish
  return view;
};

const click = (name) => fireEvent.click(screen.getByRole('button', { name }));
// The navbar options live in the hamburger menu on every screen size.
const openMenu = () => {
  if (!screen.queryByRole('navigation', { name: 'Main menu' })) click('Open menu');
};
const menuButton = (name) => {
  openMenu();
  return within(screen.getByRole('navigation', { name: 'Main menu' })).getByRole('button', { name });
};
const menuClick = (name) => fireEvent.click(menuButton(name));
// Logs in with the demo admin credentials and dismisses the success card, leaving the admin panel open.
const loginAsAdmin = () => {
  menuClick('Admin');
  fillLogin('Admin User ID', 'admin', 'Admin Password', 'admin');
  click('Continue to Admin Panel');
};
const adminPanel = () => screen.queryByRole('complementary', { name: 'Admin panel' });
const openAdminTab = (name) => fireEvent.click(screen.getByRole('tab', { name }));
const cardFor = (name) => screen.getByRole('heading', { name }).closest('.lot-card');

// jsdom has no matchMedia, which the app reads as desktop. This makes the screen portrait (mobile).
const useMobileScreen = () =>
  vi.stubGlobal('matchMedia', (query) => ({
    matches: true,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {}
  }));

const fillLogin = (userLabel, username, passwordLabel, password) => {
  fireEvent.change(screen.getByLabelText(userLabel), { target: { value: username } });
  fireEvent.change(screen.getByLabelText(passwordLabel), { target: { value: password } });
  click('Log In');
};

beforeEach(() => {
  vi.useFakeTimers();
});

describe('App: permit filter', () => {
  it('lists every lot by default', async () => {
    await renderApp();
    expect(screen.getByText(new RegExp(`Showing ${TOTAL} of ${TOTAL} lot`))).toBeInTheDocument();
  });

  it('narrows the list and the map to student lots', async () => {
    const { container } = await renderApp();
    menuClick('Green (General)');
    await advance(200);

    expect(screen.getByText(new RegExp(`Showing ${STUDENT_COUNT} of ${TOTAL} lot`))).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: FIRST_LOT.name })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: FIRST_STAFF_LOT.name })).not.toBeInTheDocument();
    expect(container.querySelectorAll('.map-lot-group')).toHaveLength(STUDENT_COUNT);
  });

  it('narrows to staff lots and back to all', async () => {
    await renderApp();
    menuClick('Yellow (Staff)');
    await advance(200);
    expect(screen.getByText(new RegExp(`Showing ${STAFF_COUNT} of ${TOTAL} lot`))).toBeInTheDocument();

    menuClick('All Lots');
    await advance(200);
    expect(screen.getByText(new RegExp(`Showing ${TOTAL} of ${TOTAL} lot`))).toBeInTheDocument();
  });
});

describe('App: layout', () => {
  const listHeading = () => screen.queryByRole('heading', { name: 'Lot Occupancy Status' });
  const mapHeading = () => screen.queryByRole('heading', { name: 'Fresno State Campus Parking Map' });

  it('shows the list and the map side by side on desktop, with no view switcher', async () => {
    await renderApp();
    expect(listHeading()).toBeInTheDocument();
    expect(mapHeading()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Split/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open menu' })).toBeInTheDocument();
  });

  it('toggles heat zones from the flame button on the map panel', async () => {
    const { container } = await renderApp();
    const studentShape = () => container.querySelector('.map-panel .lot-shape[stroke="#16a34a"]');
    expect(studentShape()).toHaveAttribute('fill', '#16a34a');

    click('Show heat zones');
    expect(studentShape().getAttribute('fill')).not.toBe('#16a34a');
    expect(screen.getByRole('button', { name: 'Hide heat zones' })).toHaveAttribute('aria-pressed', 'true');

    click('Hide heat zones');
    expect(studentShape()).toHaveAttribute('fill', '#16a34a');
  });

  it('shows only the list on a portrait (mobile) screen', async () => {
    useMobileScreen();
    await renderApp();
    expect(listHeading()).toBeInTheDocument();
    expect(mapHeading()).not.toBeInTheDocument();
  });
});

describe('App: mobile menu', () => {
  const menu = () => screen.queryByRole('navigation', { name: 'Main menu' });

  it('slides the navbar options out from the hamburger button', async () => {
    useMobileScreen();
    await renderApp();
    expect(menu()).not.toBeInTheDocument();

    click('Open menu');
    expect(menu()).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: 'Account' })).toBeInTheDocument();
    expect(within(menu()).getByRole('button', { name: 'Admin' })).toBeInTheDocument();

    click('Close menu');
    expect(menu()).not.toBeInTheDocument();
  });

  it('applies a permit filter and closes the menu', async () => {
    useMobileScreen();
    await renderApp();

    click('Open menu');
    menuClick('Yellow (Staff)');
    await advance(200);

    expect(menu()).not.toBeInTheDocument();
    expect(screen.getByText(new RegExp(`Showing ${STAFF_COUNT} of ${TOTAL} lot`))).toBeInTheDocument();
  });

  it('opens the account modal from the menu', async () => {
    useMobileScreen();
    await renderApp();

    click('Open menu');
    menuClick('Account');
    expect(screen.getByRole('heading', { name: 'User Login' })).toBeInTheDocument();
  });
});

describe('App: forecast', () => {
  const panelTitle = `${FIRST_LOT.name} Forecast`;
  const panel = () => screen.queryByRole('heading', { name: panelTitle });

  it('slides the forecast over the list from a lot card and from the map', async () => {
    const { container } = await renderApp();

    fireEvent.click(cardFor(FIRST_LOT.name));
    expect(panel()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Lot Occupancy Status' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Hourly forecast' })).toBeInTheDocument();
    expect(container.querySelector('.mini-map')).toBeNull();

    click('Lots');
    expect(panel()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lot Occupancy Status' })).toBeInTheDocument();

    fireEvent.click(container.querySelector('.map-lot-group'));
    expect(panel()).toBeInTheDocument();
  });

  it('closes with Escape and gives the list back', async () => {
    await renderApp();
    fireEvent.click(cardFor(FIRST_LOT.name));
    expect(panel()).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(panel()).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lot Occupancy Status' })).toBeInTheDocument();
  });

  it('outlines the open lot on the main map until it closes', async () => {
    const { container } = await renderApp();
    const selected = () => container.querySelectorAll('.map-panel .map-lot-group.selected');
    expect(selected()).toHaveLength(0);

    fireEvent.click(cardFor(FIRST_LOT.name));
    expect(selected()).toHaveLength(1);
    expect(selected()[0]).toHaveTextContent(FIRST_LOT.code);

    click('Lots');
    expect(selected()).toHaveLength(0);
  });

  it('closes the forecast when the permit filter hides its lot, and stays closed after', async () => {
    const { container } = await renderApp();
    fireEvent.click(cardFor(FIRST_LOT.name)); // a student lot
    menuClick('Yellow (Staff)');
    await advance(200);

    expect(panel()).not.toBeInTheDocument();
    expect(container.querySelector('.map-lot-group.selected')).toBeNull();
    expect(screen.getByText(new RegExp(`Showing ${STAFF_COUNT} of ${TOTAL} lot`))).toBeInTheDocument();

    menuClick('All Lots');
    await advance(200);
    expect(panel()).not.toBeInTheDocument();
  });

  it('ignores Escape while a modal is open over the forecast', async () => {
    await renderApp();
    fireEvent.click(cardFor(FIRST_LOT.name));
    menuClick('Account');

    fireEvent.keyDown(screen.getByLabelText('Email'), { key: 'Escape' });
    expect(panel()).toBeInTheDocument();
  });

  it('includes a mini map of the lot on mobile', async () => {
    useMobileScreen();
    const { container } = await renderApp();

    fireEvent.click(cardFor(FIRST_LOT.name));
    expect(panel()).toBeInTheDocument();
    expect(container.querySelector('.mini-map .map-lot-group.selected')).not.toBeNull();
  });

  it('keeps the open forecast in sync when the lot changes', async () => {
    await renderApp();
    fireEvent.click(cardFor(FIRST_LOT.name));
    loginAsAdmin();
    openAdminTab('Lot Availability');

    click(`Mark unavailable: ${FIRST_LOT.code}`);
    const forecast = panel().closest('.forecast-panel');
    expect(within(forecast).getByText('Unavailable')).toBeInTheDocument();
  });
});

describe('App: user account', () => {
  // Pretend to be the Django backend: reply to fetch() with this status + JSON body
  const mockBackend = (status, body) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    );

  afterEach(() => vi.restoreAllMocks());

  it('logs in, remembers the user, and logs out', async () => {
    await renderApp();
    const fetchSpy = mockBackend(200, { email: 'student@mail.fresnostate.edu', role: 'student' });

    menuClick('Account');
    fillLogin('Email', 'student@mail.fresnostate.edu', 'Password', 'password123');
    await advance(0); // let the fake backend reply

    expect(fetchSpy).toHaveBeenCalledWith('/api/accounts/login/', expect.objectContaining({ method: 'POST' }));
    expect(alert).toHaveBeenCalledWith('Login successful for student@mail.fresnostate.edu.');
    expect(JSON.parse(localStorage.getItem('flocklite_user'))).toEqual({
      username: 'student@mail.fresnostate.edu',
      email: 'student@mail.fresnostate.edu',
      role: 'student'
    });
    expect(screen.queryByRole('heading', { name: 'User Login' })).not.toBeInTheDocument();

    menuClick('student@mail.fresnostate.edu');
    click('Log Out');

    expect(localStorage.getItem('flocklite_user')).toBeNull();
    expect(menuButton('Account')).toBeInTheDocument();
  });

  it('shows the backend error and stays logged out on a wrong password', async () => {
    await renderApp();
    mockBackend(401, { error: 'Invalid email or password.' });

    menuClick('Account');
    fillLogin('Email', 'student@mail.fresnostate.edu', 'Password', 'wrongpass');
    await advance(0);

    expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
    expect(localStorage.getItem('flocklite_user')).toBeNull();
  });

  it('creates an account', async () => {
    await renderApp();
    const fetchSpy = mockBackend(201, { email: 'new@mail.fresnostate.edu', role: 'staff' });

    menuClick('Account');
    click('Create an account');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@mail.fresnostate.edu' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'staff' } });
    click('Sign Up');
    await advance(0);

    expect(fetchSpy).toHaveBeenCalledWith('/api/accounts/signup/', expect.objectContaining({
      body: JSON.stringify({ email: 'new@mail.fresnostate.edu', password: 'password123', role: 'staff' })
    }));
    expect(menuButton('new@mail.fresnostate.edu')).toBeInTheDocument();
  });

  it('rejects a short password before calling the backend', async () => {
    await renderApp();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    menuClick('Account');
    click('Create an account');
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'new@mail.fresnostate.edu' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'short' } });
    click('Sign Up');

    expect(screen.getByRole('alert')).toHaveTextContent('Password must be at least 8 characters.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('starts signed in when a user was saved earlier', async () => {
    localStorage.setItem('flocklite_user', JSON.stringify({ username: 'returning_user' }));
    await renderApp();
    expect(menuButton('returning_user')).toBeInTheDocument();
  });
});

describe('App: admin login', () => {
  it('accepts the demo credentials, shows success in the card, and opens the admin panel', async () => {
    await renderApp();
    expect(adminPanel()).not.toBeInTheDocument();

    menuClick('Admin');
    fillLogin('Admin User ID', 'admin', 'Admin Password', 'admin');

    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Admin login successful.');
    expect(adminPanel()).toBeInTheDocument();

    click('Continue to Admin Panel');
    expect(screen.queryByRole('heading', { name: 'Admin Login' })).not.toBeInTheDocument();
    expect(adminPanel()).toBeInTheDocument();

    menuClick('Admin');
    expect(screen.getByText(/Currently authenticated as/)).toBeInTheDocument();
  });

  it('opens the panel on the Image Uploads tab', async () => {
    await renderApp();
    loginAsAdmin();
    expect(screen.getByRole('tab', { name: 'Image Uploads' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(/Aerial image/)).toBeInTheDocument();
  });

  it('reopens the panel from the admin modal and closes it on log out', async () => {
    await renderApp();
    loginAsAdmin();
    click('Hide Admin Panel');
    expect(adminPanel()).not.toBeInTheDocument();

    menuClick('Admin');
    click('Open Admin Panel');
    expect(adminPanel()).toBeInTheDocument();

    menuClick('Admin');
    click('Log Out');
    expect(adminPanel()).not.toBeInTheDocument();
  });

  it('rejects wrong credentials and keeps the modal open', async () => {
    await renderApp();

    menuClick('Admin');
    fillLogin('Admin User ID', 'admin', 'Admin Password', 'wrong');

    expect(alert).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Admin login failed.');
    expect(screen.getByRole('heading', { name: 'Admin Login' })).toBeInTheDocument();
    expect(screen.queryByText(/Currently authenticated as/)).not.toBeInTheDocument();
    expect(adminPanel()).not.toBeInTheDocument();
  });
});

describe('App: admin image upload', () => {
  const png = (name) => new File(['png'], name, { type: 'image/png' });
  const chooseFile = (file) =>
    fireEvent.change(screen.getByLabelText(/Aerial image/), { target: { files: [file] } });
  const mockBackend = (status, body) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    );
  const openUploads = async () => {
    await renderApp();
    loginAsAdmin();
  };

  afterEach(() => vi.restoreAllMocks());

  it('sends the image to the processor, shows the count, and reloads the lots', async () => {
    await openUploads();
    const fetchSpy = mockBackend(200, { lot: 'P20', cars: 120, available: 80, total_spaces: 200, percent_open: 40 });
    expect(screen.getByRole('button', { name: /Upload & Run Processor/ })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Parking lot'), { target: { value: 'P20' } });
    chooseFile(png('p20.png'));
    expect(screen.getByText('p20.png')).toBeInTheDocument();

    click(/Upload & Run Processor/);
    await advance(0);

    expect(fetchSpy).toHaveBeenCalledWith('/api/lots/upload/', expect.objectContaining({ method: 'POST' }));
    const body = fetchSpy.mock.calls[0][1].body;
    expect(body.get('lot')).toBe('P20');
    expect(body.get('image').name).toBe('p20.png');

    expect(screen.getByRole('status')).toHaveTextContent('P20: 120 cars, 80 of 200 spots open (40% available)');
    expect(screen.queryByText('p20.png')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Loading...' })).toBeDisabled(); // lots reloading
  });

  it('shows the backend error when processing fails', async () => {
    await openUploads();
    mockBackend(400, { error: 'P9 has no rows mapped in lot_directory.json yet.' });

    chooseFile(png('lot.png'));
    click(/Upload & Run Processor/);
    await advance(0);

    expect(screen.getByRole('alert')).toHaveTextContent('P9 has no rows mapped in lot_directory.json yet.');
  });

  it('rejects files that are not PNG or JPEG without calling the backend', async () => {
    await openUploads();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    chooseFile(new File(['gif'], 'lot.gif', { type: 'image/gif' }));

    expect(screen.getByRole('alert')).toHaveTextContent('lot.gif: only PNG or JPEG images can be processed.');
    expect(screen.getByRole('button', { name: /Upload & Run Processor/ })).toBeDisabled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('App: admin lot availability', () => {
  const openAvailability = () => {
    loginAsAdmin();
    openAdminTab('Lot Availability');
  };

  it('has no reason field', async () => {
    await renderApp();
    openAvailability();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('marks a lot unavailable and back', async () => {
    const { container } = await renderApp();
    openAvailability();

    click(`Mark unavailable: ${FIRST_LOT.code}`);

    const card = cardFor(FIRST_LOT.name);
    expect(within(card).getByText('Unavailable')).toBeInTheDocument();
    const mapLot = [...container.querySelectorAll('.map-panel .map-lot-group')]
      .find((g) => g.querySelector('text')?.textContent === FIRST_LOT.code);
    expect(mapLot).toHaveTextContent('Unavailable');

    click(`Mark available: ${FIRST_LOT.code}`);
    expect(within(cardFor(FIRST_LOT.name)).queryByText('Unavailable')).not.toBeInTheDocument();
  });

  it('keeps a lot unavailable after the data refreshes', async () => {
    await renderApp();
    openAvailability();
    click(`Mark unavailable: ${FIRST_LOT.code}`);

    click('Refresh');
    await advance(200);
    expect(within(cardFor(FIRST_LOT.name)).getByText('Unavailable')).toBeInTheDocument();
  });
});

describe('App: admin system tab', () => {
  const openSystem = () => {
    loginAsAdmin();
    openAdminTab('System');
  };
  const status = () => screen.getByRole('region', { name: 'Connection status' });
  const log = () => screen.getByRole('region', { name: 'System log' });

  afterEach(() => vi.restoreAllMocks());

  it('shows the data source and the last lot load, and refreshes on demand', async () => {
    await renderApp();
    openSystem();

    expect(within(status()).getByText('Mock data')).toBeInTheDocument();
    expect(within(status()).getByText(/\(\d+ ms\)/)).toBeInTheDocument();
    expect(within(status()).getByText('None')).toBeInTheDocument();

    click('Refresh lots now');
    expect(within(status()).getByRole('button', { name: /Loading/ })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: /Loading/ })).toHaveLength(2); // the panel's and the lot list's

    await advance(200);
    expect(within(status()).getByRole('button', { name: /Refresh lots now/ })).toBeEnabled();
  });

  it('records a failed upload as the last error', async () => {
    await renderApp();
    loginAsAdmin();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'Processor crashed' }), { status: 500 })
    );
    fireEvent.change(screen.getByLabelText(/Aerial image/), {
      target: { files: [new File(['png'], 'lot.png', { type: 'image/png' })] }
    });
    click(/Upload & Run Processor/);
    await advance(0);

    openAdminTab('System');
    expect(within(status()).getByText(/Upload failed for .*: Processor crashed/)).toBeInTheDocument();
    expect(within(log()).getByText(/\[ADMIN\] Upload failed/)).toBeInTheDocument();
  });

  it('shows the log and clears it', async () => {
    await renderApp();
    openSystem();

    expect(within(log()).getByText(/Admin login successful/)).toBeInTheDocument();
    click('Clear log');
    expect(within(log()).queryByText(/Admin login successful/)).not.toBeInTheDocument();
    expect(within(log()).getByText('No entries.')).toBeInTheDocument();
    expect(within(log()).getByRole('button', { name: /Clear log/ })).toBeDisabled();
    expect(within(log()).getByRole('button', { name: /Download log/ })).toBeDisabled();
  });

  it('downloads the log as a text file, oldest line first', async () => {
    await renderApp();
    openSystem();

    let blob;
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn((b) => { blob = b; return 'blob:log'; }), revokeObjectURL: vi.fn() });
    let downloadName;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      downloadName = this.download;
    });

    click('Download log');

    expect(downloadName).toMatch(/^flock-system-log-\d{4}-\d{2}-\d{2}-\d{4}\.txt$/);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:log');
    const lines = (await blob.text()).trim().split('\n');
    expect(lines[0]).toContain('FlockLite Demo initialized');
    expect(lines.at(-1)).toContain('Admin login successful');
    vi.unstubAllGlobals();
  });
});

describe('App: favorite parking lot', () => {
  beforeEach(() => {
    localStorage.removeItem('flocklite_favorite_lot');
  });

  it('moves a favorited lot to the top of the list', async () => {
    await renderApp();

    const favoriteLot = INITIAL_LOTS[1];

    fireEvent.click(
      screen.getByRole('button', {
        name: `Favorite ${favoriteLot.name}`
      })
    );

    const cards = document.querySelectorAll('.lot-cards .lot-card');

    expect(cards[0]).toHaveAttribute(
      'data-lot-id',
      favoriteLot.id
    );
  });

  it('switches favorites and removes the selected favorite', async () => {
    await renderApp();

    const firstLot = INITIAL_LOTS[1];
    const secondLot = INITIAL_LOTS[2];

    //favorite the first lot
    fireEvent.click(
      screen.getByRole('button', {
        name: `Favorite ${firstLot.name}`
      })
    );

    //switch the favorite to another lot
    fireEvent.click(
      screen.getByRole('button', {
        name: `Favorite ${secondLot.name}`
      })
    );

    //check that the second lot moved to the top
    const cards = document.querySelectorAll('.lot-cards .lot-card');

    expect(cards[0]).toHaveAttribute(
      'data-lot-id',
      secondLot.id
    );

    //remove the favorite
    fireEvent.click(
      screen.getByRole('button', {
        name: `Remove ${secondLot.name} from favorites`
      })
    );

    //check that the favorite was removed from browser storage
    expect(localStorage.getItem('flocklite_favorite_lot')).toBeNull();
  });

  it('restores a saved favorite when the app loads', async () => {
    const favoriteLot = INITIAL_LOTS[1];

    //simulate a favorite saved from an earlier visit
    localStorage.setItem(
      'flocklite_favorite_lot',
      favoriteLot.id
    );

    //load the application
    await renderApp();

    //check that the saved favorite appears first
    const cards = document.querySelectorAll('.lot-cards .lot-card');

    expect(cards[0]).toHaveAttribute(
      'data-lot-id',
      favoriteLot.id
    );

    //check that the favorite button is selected
    expect(
      screen.getByRole('button', {
        name: `Remove ${favoriteLot.name} from favorites`
      })
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not open the forecast when clicking the favorite star', async () => {
    await renderApp();

    const favoriteLot = INITIAL_LOTS[1];

    //click the favorite star
    fireEvent.click(
      screen.getByRole('button', {
        name: `Favorite ${favoriteLot.name}`
      })
    );

    //check that the forecast did not open
    expect(
      screen.queryByRole('heading', {
        name: `${favoriteLot.name} Forecast`
      })
    ).not.toBeInTheDocument();

    //check that the lot list is still visible
    expect(
      screen.getByRole('heading', {
        name: 'Lot Occupancy Status'
      })
    ).toBeInTheDocument();
  });
});
