# 🎄 Eliza · Toda tu empresa, en una sola IA

**Hackathon Supabase Builder Day · Rosario, Argentina · 10/12/2026**
**Autor: Franco Ledesma · Andrómeda**

🌐 **Demo en vivo / Live demo:** https://francoledesma12-bit.github.io/eliza/
🗳️ **Votar / Vote:** https://supabase.com/builderday/city/rosario

---

## 🇦🇷 Español

### ¿Qué es Eliza?

En 1966 nació **ELIZA**, el primer programa que charlaba. Fingía entender.
**Ariana no finge: entiende, consulta, decide y actúa.**

Eliza es una tienda de demostración manejada de punta a punta por Ariana, una IA que:

- **Atiende** clientes al instante (mediana real: 1,3 segundos)
- **Vende** al contado, en cuotas o con seña del 10%
- **Nunca inventa un precio**: los calcula el sistema, no la IA, y un "portero" rechaza cualquier número que no salga de la calculadora
- **Deriva a un humano** lo que no le corresponde (reclamos, precios mayoristas, cobros)
- **Mueve el depósito**: los pedidos avanzan con seguimiento (preparar → listo → entregado)
- **Solicita y espera el OK humano** para lo importante: transferencias desde el depósito central, compras de reposición, cobrar saldos de señas
- **Rescata clientes** que preguntaron y no compraron
- **Le rinde cuentas al dueño** con los números del instante: ventas, ganancia, stock crítico
- **Trabaja 24/7**: la campaña de USD 5.000 se gasta sola y el negocio sigue girando aunque nadie mire

### 🧪 Prototipo con respaldo real

Eliza es un prototipo construido en 90 minutos, pero **el mismo circuito ya trabaja hace 20 meses en una empresa real de Rosario**: responde en 16 segundos lo que antes tardaba horas, atiende 6.223 mensajes por mes y cargó sola $44 millones en pedidos en un mes.

### 🏗️ Arquitectura (el núcleo)

```mermaid
flowchart TD
    subgraph CLIENTES["👤 Clientes"]
        WEB["🌐 Tienda web"]
        WA["💬 Chat estilo WhatsApp"]
    end

    subgraph SUPABASE["⚡ SUPABASE · todo vive acá"]
        subgraph FUNCIONES["Funciones Edge"]
            ARIANA["🧠 ariana<br/>atiende y vende"]
            JEFA["📊 jefa<br/>números para el dueño"]
            CAMPANA["📣 campana<br/>publicidad USD 5.000"]
            WEBF["🖥️ web<br/>espejo de la página"]
        end
        subgraph BASE["🗄️ Postgres · una sola verdad"]
            PROD["productos + stock<br/>local y depósito central"]
            PED["pedidos + seguimiento"]
            MSJ["mensajes"]
            EVT["eventos<br/>registro con hora de TODO"]
            TAR["tareas<br/>🙋 lo que espera humano"]
        end
        VECTOR["🔍 Vector + IA propia<br/>entiende qué busca el cliente"]
        CRON["⏰ pg_cron · cada minuto<br/>vida 24/7, rescates, solicitudes"]
        RT["📡 Realtime<br/>todo se mueve en vivo"]
        AUTH["🔐 Auth<br/>equipo y dueño"]
        STO["📦 Storage<br/>espejo de la web"]
    end

    subgraph HUMANOS["🙋 Humanos (el equipo)"]
        DUENO["👑 Dueño<br/>pregunta y decide"]
        DEPO["🏭 Depósito<br/>marca pedidos, aprueba tareas"]
    end

    CALC["🧮 Calculadora de precios<br/>EN CÓDIGO, la IA no la toca"]
    PORTERO["🚪 Portero<br/>bloquea precios inventados"]
    IA["🤖 DeepSeek<br/>solo redacta"]

    WEB --> ARIANA
    WA --> ARIANA
    ARIANA --> VECTOR --> PROD
    ARIANA --> CALC --> PORTERO --> ARIANA
    ARIANA --> IA --> PORTERO
    ARIANA -->|no me corresponde| TAR
    PROD --> PED --> EVT
    CRON --> EVT
    CRON -->|sin stock| TAR
    TAR -->|OK humano| DEPO
    DUENO --> JEFA --> BASE
    CAMPANA --> EVT
    RT --> WEB
    AUTH --> DUENO
    AUTH --> DEPO
```

### ❓ Preguntas frecuentes

**¿La IA puede alucinar un precio?**
No. Los precios los calcula una fórmula en código (12 cuotas = lista × 1,4493 ÷ 12; contado = lista × 0,95; todo redondeado a los $100). Antes de enviar cada respuesta, un *portero* revisa todos los números: si hay un monto que no salió de la calculadora, la respuesta se rechaza y Ariana deriva a una persona.

**¿Qué hace sola y qué espera a un humano?**
Sola: atender, vender, descontar stock, avanzar pedidos, gastar la publicidad, rescatar clientes, alertar.
Espera OK humano (queda "solicitado" en la bandeja del equipo): transferencias entre depósito y local, compras de reposición, cobrar el saldo de una seña, atender a un cliente derivado.

**¿Los datos del tablero son reales?**
Sí, todo sale de la base en tiempo real y queda registrado con hora en la tabla de eventos. Es auditable: lo que ves pasar quedó escrito.

**¿Cuánto cuesta la IA?**
Centavos: 76 respuestas cuestan 2 centavos de dólar. El resto es Supabase.

**¿Cómo se compra?**
Tocás "¡Lo quiero! 🎁", ponés tu nombre y listo: el stock baja y el pedido aparece en el depósito, atómico (o pasa todo, o no pasa nada; sin sobreventa).

**¿Qué piezas de Supabase usa?**
Ocho: Postgres, Realtime, Edge Functions, IA de embeddings propia de Supabase (gte-small), pgvector, Auth, Storage y pg_cron. La web está espejada dentro del propio Supabase Storage.

---

## 🇬🇧 English

### What is Eliza?

In 1966, **ELIZA** was born: the first program that could chat. It pretended to understand.
**Ariana doesn't pretend: she understands, checks, decides and acts.**

Eliza is a demo store run end-to-end by Ariana, an AI that:

- **Answers** customers instantly (real median: 1.3 seconds)
- **Sells** with cash, installments or a 10% deposit
- **Never makes up a price**: prices are computed by code, not by the AI, and a *gatekeeper* rejects any number that didn't come from the calculator
- **Hands off to a human** whatever isn't hers (complaints, wholesale pricing, payments)
- **Runs the warehouse**: orders move with tracking (prepare → ready → delivered)
- **Requests and waits for human approval** on what matters: stock transfers from the central warehouse, restock purchases, collecting deposit balances
- **Rescues customers** who asked but didn't buy
- **Reports to the owner** with up-to-the-second numbers: sales, profit, critical stock
- **Works 24/7**: the USD 5,000 ad campaign spends itself and the business keeps moving even when nobody is watching

### 🧪 A prototype with real-world proof

Eliza was built in 90 minutes, but **the same circuit has been running for 20 months at a real company in Rosario, Argentina**: it answers in 16 seconds what used to take hours, handles 6,223 messages a month, and loaded USD-equivalent $44M (ARS) in orders by itself in a single month.

### ❓ FAQ

**Can the AI hallucinate a price?**
No. Prices come from a code formula. A gatekeeper checks every number before each reply goes out; anything not produced by the calculator gets the reply rejected and handed to a human.

**What runs alone vs. waits for a human?**
Alone: answering, selling, stock decrement, order tracking, ad spend, customer rescue, alerts.
Waits for human approval (shows as "requested" in the team inbox): warehouse transfers, restock purchases, collecting deposit balances, attending handed-off customers.

**Is the dashboard data real?**
Yes — everything comes from the database in realtime and is logged with timestamps in the events table. Fully auditable.

**Which Supabase features does it use?**
Eight: Postgres, Realtime, Edge Functions, Supabase's own embeddings AI (gte-small), pgvector, Auth, Storage and pg_cron. The site itself is mirrored inside Supabase Storage.

---

*Hecho con ❤️ en 90 minutos · Hackathon Supabase Builder Day Rosario · Franco Ledesma · Andrómeda*
