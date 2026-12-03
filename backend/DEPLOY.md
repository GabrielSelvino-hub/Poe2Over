# Deploy da API — Olho O Poe Aee! (Vercel + Neon PostgreSQL)

A pasta `backend/` é um projeto independente otimizado para o **plano gratuito (Hobby)** da **Vercel** (usa apenas **1 Serverless Function** catch-all em `api/index.ts`, respeitando o limite de 12 funções do plano gratuito) + **Neon PostgreSQL**.

## 1. Criar o banco no Neon
1. Acesse [neon.tech](https://neon.tech) e crie um novo projeto (ex.: `olho-o-poe-aee`).
2. Copie a **Connection String** (formato `postgresql://neondb_owner:...@ep-xxxx.neon.tech/neondb?sslmode=require`).
3. Crie o arquivo `backend/.env` baseado em `backend/.env.example` e cole sua `DATABASE_URL`.
4. Crie todas as tabelas no Neon com um único comando:
   ```powershell
   cd C:\Projetos\Poe2Over\backend
   npm install
   npm run migrate
   ```

## 2. Subir a API na Vercel
1. Faça push do repositório `Poe2Over` para o seu GitHub (`git push -u origin main`).
2. Acesse [vercel.com](https://vercel.com) → **Add New → Project** e importe seu repositório `Poe2Over`.
3. Em **Root Directory**, selecione `backend`.
4. Em **Environment Variables**, adicione:
   - `DATABASE_URL` = *(a Connection String copiada do Neon)*
5. Clique em **Deploy**.
6. Teste abrindo `https://SEU-PROJETO.vercel.app/api/health` — deve retornar:
   ```json
   { "ok": true, "kind": "neon" }
   ```

## 3. Conectar o App Desktop (`Olho O Poe Aee!`)
1. Abra o **Olho O Poe Aee!**.
2. Vá em **Configurações → Clã e Nuvem** (ou diretamente no topo da aba **Clã**).
3. Cole a URL da sua API na Vercel (ex.: `https://SEU-PROJETO.vercel.app`).
4. Clique em **Criar meu perfil**, crie seu **Clã** e envie o **código de 4 caracteres** (ou o link `https://SEU-PROJETO.vercel.app/open/XXXX`) para seus amigos!

## Rodar localmente (sem precisar de Neon ainda)
Se quiser testar tudo no seu PC antes de criar a conta na Vercel/Neon:
```powershell
cd C:\Projetos\Poe2Over\backend
npm run dev
```
Sem `DATABASE_URL`, a API usa automaticamente `.local-db.json` em `http://127.0.0.1:3001`.
