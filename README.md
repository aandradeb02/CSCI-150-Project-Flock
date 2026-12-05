# CSCI-150-Project-Flock: Operation Flock Lite

Real-time parking lot occupancy monitoring for Fresno State campus parking.

---

## Prerequisites: Installing Docker & Docker Compose

If Docker is not already installed on your machine:

### Linux (Ubuntu / Debian)
```bash
sudo apt update  
sudo apt install -y docker.io docker-compose-v2  
sudo usermod -aG docker $USER  
newgrp docker  
```

### macOS & Windows
Download and install [Docker Desktop](https://www.docker.com/products/docker-desktop/). Ensure Docker Desktop is running before proceeding.

---

## Running the Application with Docker

From the root directory of this repository:

### 1. Build and Start All Containers
```bash
docker compose up -d --build
```

This starts all three services in the background:
* **PostgreSQL Database** (`flocklite-db`) — database storage on port `5432` (internal network).
* **Django Backend / Database API** (`flocklite-backend`) — available on port `800`.
* **React Frontend** (`frontend`) — available on port `5173`.

### Database Initialization

- Django automatically applies database migrations during startup.
- A fresh database is populated with all 13 mapped parking lots, representing 5,079 parking spaces.
- Initial parking availability data was generated using the image processor on existing aerial images.
- If parking data already exists, the startup process preserves it instead of reloading the sample data.
- Existing databases are not automatically populated with additional parking lots.
- P1 and P20 intentionally start without stored availability data and use frontend mock values until their aerial images are processed. This allows us to demonstrate live parking availability updates.

### 2. Verify Container Status
```bash
docker compose ps
```

### 3. Open in Your Web Browser
* **Frontend Dashboard**: [http://127.0.0.1:5173](http://127.0.0.1:5173)
* **Backend API (Lot Occupancy)**: [http://127.0.0.1:800/api/lots](http://127.0.0.1:800/api/lots)
* **Django Admin**: [http://127.0.0.1:800/admin/](http://127.0.0.1:800/admin/)

---

## Running Commands Inside the Docker Container

You can run commands directly inside the running containers using `docker compose exec <COMMAND>` without needing a local Python or PostgreSQL installation.

### Opening an Interactive Shell
To get an interactive shell inside the backend container:
```bash
docker compose exec backend sh
```
*(Any code edits made in `database/dev/` on your host machine are automatically synced into the container via live volume mounts).*

---

## Running the Image Processor

The processor counts cars in an aerial image and saves the result to the database.
The API and the webpage show the new numbers after a refresh.

With the containers running (`docker compose up -d`), run from the repository root:

```bash
docker compose exec backend python manage.py process_image <image> --lot <lot name> --total <spaces>
```

- `<image>`: a file in `backend/images/` (e.g. `testimg5.png`)
- `--lot`: the lot to update. Use a campus lot code like `P20` so it shows on the map.
- `--total`: Required for unmapped lots without an existing stored capacity. Mapped lot capacities are determined automatically.

Examples:
```bash
docker compose exec backend python manage.py process_image student_p1.jpg --lot P1
docker compose exec backend python manage.py process_image student_p20_1.jpg --lot P20
```

Then refresh http://127.0.0.1:800/api/lots and http://localhost:5173 to see the update.

Notes:
- The first run downloads the YOLO model and takes a little longer.
- Each run saves `backend/zone_check_<image>.png`, showing which cars were counted
  (green = counted, red = outside the zones). Zones are set per image in `ZONES` in `backend/processor_v2.py`.

---

## Running Database and REST API Tests

```bash
docker compose exec backend python manage.py test parking
```

Runs five automated tests covering database operations, data retrieval, occupancy calculations and API responses.

## Viewing Logs & Stopping Containers

* **View live logs for all services**:
  ```bash
  docker compose logs -f
  ```
* **View logs for backend only**:
  ```bash
  docker compose logs -f backend
  ```
* **Stop all containers**:
  ```bash
  docker compose down
  ```
* **Stop and delete database** (resets database to clean state):
  ```bash
  docker compose down -v
  ```
