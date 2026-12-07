# DevOps Intern Task: Ship the DevOps Test Store

## What this task is about

So far you have learned Linux, Git, networking, scripting, Docker, Docker Compose, Docker Swarm, Nginx, SSH, GitHub Actions, Azure, Azure DevOps, OWASP Dep-Scan and SonarQube Cloud, plus blue-green deployment. This task joins all of it into one real project.

You will get an application made of an **Angular frontend** and **.NET microservices**. Your job is to take it from "code in a folder" to "running live on the internet with a real domain". Nobody will give you ready-made files. You have to understand the application yourself and build everything around it.

The task has **two phases**:

- **Phase 1:** run everything locally, then on your local Ubuntu server, with pipelines and blue-green deployment.
- **Phase 2:** move the same setup to a cloud VM and run it on a live domain.

Documentation is part of the task. **Your documentation skills are checked as well as your technical work.** See the [Documentation rules](#documentation-rules) before you start.

---

## The application

The code is in this folder:

| Part | Folder | What it is |
|---|---|---|
| Frontend (FE) | `client/` | Two Angular apps (the **store app** and the **admin portal**) and two shared libraries |
| Backend (BE) | `server/` | A gateway, six API services, one background worker and a set of shared internal packages |

The application also needs **PostgreSQL** (one database per service), **RabbitMQ** and **Redis**.

Read `README.md`, `server/README.md` and `client/README.md` first. They explain how the application runs on a developer machine. They do **not** explain Docker, pipelines or deployment. That part is your job.

---

# PHASE 1: Local setup, pipelines and deployment on local Ubuntu

## Step 1: Understand the application

Before you write anything, understand how the application works.

Find out:
- What each service does and which port it uses.
- Which service talks to which (the gateway, the services, the database, RabbitMQ, Redis). 
- How the frontend talks to the backend.
- What settings and secrets each service needs to start. **Every service refuses to start without its settings.**
- What the shared internal packages (`building-blocks`) are, and why every service needs them before it can build.
- The build order and the run order.

**Output:** an architecture diagram you drew yourself (draw.io or similar) and a short explanation of each service in your document.

## Step 2: Write a Dockerfile for every service and the frontend

- One Dockerfile for **each backend service** (gateway, identity, catalog, customer, inventory, order, notification API, notification worker).
- A Dockerfile for the **frontend** (store app and admin portal).
- Images should be small and clean. Use multi-stage builds.
- **No secrets inside any image.** All settings must come from outside at run time.
- Work out how the services get the internal `building-blocks` packages during the image build.

**Output:** every image builds without errors and every container starts when it is given the right settings.

## Step 3: Docker Compose for local testing

Make **one Docker Compose file** that runs the **whole application inside Docker** on your machine:
- all backend services and the worker
- the gateway
- both frontend apps
- PostgreSQL, RabbitMQ and Redis

Rules:
- Everything runs in Docker. Nothing runs directly on your machine.
- Database data must survive a container restart (use volumes).
- Services must talk to each other by service name over a Docker network.
- Secrets go in a `.env` file that is **never committed** to Git. Commit a `.env.example` with dummy values instead.
- Database migrations must be applied before the services start.

**Output:** you open the store app and the admin portal in the browser, log in, and place an order, and it works from start to finish.

## Step 4: Create the repositories in Azure DevOps

Create **two repositories** in Azure DevOps:

| Repository | What goes inside |
|---|---|
| `DevOps-DITS-TEST-FE` | The `client/` code |
| `DevOps-DITS-TEST-BE` | The `server/` code |

- Push the latest code to each repository, along with your Dockerfiles and the Compose file.
- Protect the `main` branch. Nobody pushes to `main` directly. All changes go through a Pull Request (PR).
- Add a proper `.gitignore` so build outputs, `node_modules` and `.env` files are not committed.

## Step 5: PR pipelines

A PR pipeline runs automatically when someone opens a Pull Request. If the pipeline fails, the PR cannot be merged. Set this up with **branch policies and build validation**.

### Frontend: one PR pipeline
`DevOps-DITS-TEST-FE` has **one** PR pipeline.

### Backend: one PR pipeline per service
`DevOps-DITS-TEST-BE` has **a separate PR pipeline for each service**.
- If a PR changes only the `catalog-service` folder, **only the catalog pipeline runs**. The other pipelines must not run.
- Think about this: what should happen when someone changes the shared `building-blocks` packages that every service depends on?

### Steps every PR pipeline must have
1. **CI:** restore and install dependencies.
2. **Build.**
3. **Test:** run the unit tests and publish the test results and code coverage.
4. **SonarQube Cloud:** code analysis with the Quality Gate result shown on the PR.
5. **OWASP Dep-Scan:** dependency vulnerability scan, with the report published as a pipeline artifact.
6. **Docker build:** make sure the image still builds.

## Step 6: Deployment pipelines

### Frontend: one deployment pipeline
It builds the frontend image, pushes it to a registry and deploys it.

### Backend: one deployment pipeline per service
**Each service has its own deployment pipeline.** Deploying catalog must not touch order, identity or any other service.

All deployment pipelines:
- Run when code is merged to `main`.
- Build the Docker image, tag it with a version (not only `latest`) and push it to a container registry.
- Deploy to your **local Ubuntu server over SSH**.
- Keep all secrets in Azure DevOps (variable groups, secret variables, or Azure Key Vault). **No secrets in YAML files or in Git.**

### Reusable pipeline templates (for Step 5 and Step 6)
There are 9 PR pipelines (1 frontend and 8 backend) and 9 deployment pipelines. **Do not copy and paste the same steps into each one.**
- Write the common steps once as **templates**, for example build, test, SonarQube, Dep-Scan, Docker build and push, and blue-green deploy.
- Each pipeline should be short. It only calls the templates and passes in its own values, such as the service name, folder, port and image name.
- Keep the templates in **one place** and use them from both repositories.
- **Proof:** to add a new step (for example a new scan) to all pipelines, you change only one file.

## Step 7: Prepare the local Ubuntu server

On the Ubuntu server:
- Install what is needed (Docker, Nginx and so on).
- Make a Docker Compose file **only for the dependencies**: PostgreSQL, RabbitMQ and Redis. **No application services in this file.** The application services are deployed by the pipelines.
- Data must be kept in volumes so it is not lost.
- The SSH connection from the pipeline must use a key, not a password.

## Step 8: Blue-green deployment (zero downtime)

When a pipeline deploys a new version, **the application must not go down**, not even for a few seconds.

For every service and the frontend:
- Keep two copies: **Blue** (the live version) and **Green** (the new version).
- Deploy the new version to the copy that is not live.
- Run a **health check** on the new copy.
- If the health check passes, **switch the traffic** to the new copy through Nginx.
- If the health check fails, **do not switch**. The old version stays live and the pipeline fails.
- Keep a way to **roll back** to the previous version quickly.

**Proof:** while a deployment is running, keep refreshing the app or run a loop that calls the API. Show that no request fails during the switch.

## Step 9: Local domain with Nginx reverse proxy

- Edit the `hosts` file so local domains point to your Ubuntu server, for example:
  - `store.dits.local` for the store app
  - `admin.dits.local` for the admin portal
  - `api.dits.local` for the gateway
- Configure **Nginx as a reverse proxy** so each domain goes to the right container.
- Nginx is also where the blue/green traffic switch happens.

**Phase 1 is done when:** all services, the worker, both frontend apps, the databases, RabbitMQ and Redis are running on the Ubuntu server. The application opens on the local domains, login and ordering work, and a new deployment happens with zero downtime.

---

# PHASE 2: Cloud VM and live domain

Start Phase 2 only after Phase 1 is complete and your Phase 1 document is submitted.

## Step 10: Get a cloud VM

- Create a Linux VM in **Azure**, or any cloud that offers a free VM.
- If no free option works, buy the **smallest VM that can run the application**. You need it for **1 or 2 days only**, so the cost stays small.
- Open only the ports you actually need. Do not leave everything open to the internet.
- Use SSH key login only.
- **Stop or delete the VM when the task is finished.** Record in your document what it cost.

## Step 11: Azure DevOps agent on the VM

- Install and configure a **self-hosted Azure DevOps agent** on the VM.
- The agent must run as a service, so it keeps running after a reboot.
- Show the agent as **Online** in Azure DevOps.

## Step 12: Deployment pipelines for the VM

- Make the deployment pipelines (FE and each BE service) deploy to the VM using the agent.
- Install every dependency the application needs on the VM: PostgreSQL, RabbitMQ and Redis (with the dependency-only Compose file), Docker and Nginx.
- Blue-green deployment must work on the VM exactly as it did locally.

## Step 13: Free domain and live site

- Get a **free domain** (or a free subdomain) from any provider.
- Point the domain to the VM's **public IP** using DNS records.
- Configure Nginx on the VM for the domain (store app, admin portal and API).
## Step 14: Server hardening

The VM is open to the internet, so lock it down:
- **Firewall (ufw):** allow only the ports you need (your SSH port, HTTP and HTTPS). Block everything else, including the database, RabbitMQ and Redis ports, from outside.
- **fail2ban:** automatically block IP addresses that keep failing SSH logins.
- **Custom SSH port:** move SSH off port 22, keep key-only login, and turn off root login.
- **Non-root containers:** no application container runs as the root user. Update your Dockerfiles for this.
- **Force HTTPS:** add a free SSL certificate. Every HTTP request must redirect to HTTPS.
- **Rate limiting in Nginx:** limit how many requests one IP can send, especially to the login API.

**Proof:**
- The firewall status and the fail2ban status.
- A port scan from outside that shows only the allowed ports open.
- `http://` redirecting to `https://`.
- A container's user showing it is not root.
- Nginx returning "too many requests" when you send a burst of requests.

**Phase 2 is done when:** the application runs on the live domain over HTTPS from any browser, every microservice, the database and the other dependencies are running, login and ordering work, the server is hardened, and a pipeline deployment updates the live site with zero downtime.

---

## Documentation rules

You must write a **Word document** for the work. It is checked as part of the task.

- Make **one document for Phase 1** and **one document for Phase 2**, or one document with clear sections for each phase.
- **Every step** must have:
  - **What** you did and **why**.
  - The **commands and configuration** you used. Explain them; don't just paste them.
  - **Screenshots** of every important screen, such as builds, pipeline runs, the Azure DevOps settings, running containers, the browser output, SonarQube and Dep-Scan results, and the agent status.
  - **Problems you faced and how you fixed them.** This section matters a lot.
- Start with a **table of contents** and an **architecture diagram**.
- Add a **final section** that walks through the whole flow: code change, PR, PR pipeline, merge, deployment pipeline, blue-green switch, live.
- **Hide all secrets** in screenshots (passwords, keys, tokens, connection strings). Blur them before you add the screenshot.
- Write in simple, clear English that a new team member could follow.

---

## General rules

1. **Never commit secrets.** Not in code, not in YAML, not in Docker images, not in screenshots.
2. Work through PRs. No direct pushes to `main`.
3. If you are stuck, research first, then ask. Write down what you tried.
4. Shut down the cloud resources when you are done, so cost stays low.

## Final submission checklist

**Phase 1**
- [ ] Architecture diagram and service explanations
- [ ] Dockerfiles for all backend services, the worker and the frontend
- [ ] A local Docker Compose file that runs the full application
- [ ] The `DevOps-DITS-TEST-FE` and `DevOps-DITS-TEST-BE` repositories with the latest code
- [ ] One FE PR pipeline and a separate PR pipeline for each BE service, triggered only by changes to that service
- [ ] PR pipelines that run CI, build, test, SonarQube Cloud, OWASP Dep-Scan and a Docker build
- [ ] One FE deployment pipeline and a separate deployment pipeline for each BE service
- [ ] Reusable pipeline templates, with no copy-pasted steps across pipelines
- [ ] Deployment to local Ubuntu over SSH, with a Compose file for the dependencies only
- [ ] Zero-downtime blue-green deployment with health checks and rollback
- [ ] Local domains through the hosts file and an Nginx reverse proxy
- [ ] Phase 1 Word document with screenshots

**Phase 2**
- [ ] A cloud VM created, secured and documented, including its cost
- [ ] A self-hosted Azure DevOps agent on the VM, showing as Online
- [ ] Pipelines deploying to the VM with blue-green deployment
- [ ] A free domain pointed to the VM's public IP
- [ ] The application running live on the domain over HTTPS, with every service up
- [ ] Server hardening: ufw, fail2ban, a custom SSH port, non-root containers, forced HTTPS and Nginx rate limiting
- [ ] Phase 2 Word document with screenshots
- [ ] The VM stopped or deleted after review
