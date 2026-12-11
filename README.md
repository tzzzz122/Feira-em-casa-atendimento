# Atendimento — A Feira em Sua Casa

Este projeto é um ponto de partida implantável para receber webhooks, responder com IA e pausar o robô quando o cliente pedir a atendente Manu.

## Importante antes de ligar no WhatsApp

O endpoint de entrada é `POST /zapi/webhook`. O código tenta identificar telefone e texto em campos comuns, mas o formato real do evento precisa ser conferido com um payload de teste do seu Z-API Omni.

O envio de mensagens usa `ZAPI_SEND_URL` e `ZAPI_TOKEN` como variáveis de ambiente. **Não preencha esses valores por adivinhação**: use o endpoint, método, cabeçalhos e formato de corpo exatos da documentação REST da sua conta Omni. O scaffold não envia mensagens até essas variáveis serem configuradas.

## Implantação simples no Render

1. Crie um repositório GitHub e envie estes arquivos.
2. No Render, escolha **New → Web Service** e conecte o repositório.
3. Build command: `npm install`; Start command: `npm start`.
4. Cadastre `OPENAI_API_KEY`, `ZAPI_SEND_URL` e `ZAPI_TOKEN` nas variáveis do serviço.
5. Após publicar, teste `https://SEU-SERVICO.onrender.com/health`.
6. No Z-API Omni, adicione o webhook `https://SEU-SERVICO.onrender.com/zapi/webhook`.
7. Selecione somente eventos de mensagens recebidas no início. Não habilite todos os eventos até validar o payload.

## Transferência para Manu

Quando a mensagem contém “atendente”, “humano” ou “Manu”, o serviço registra o telefone em uma fila em memória, envia uma mensagem de encaminhamento e pausa as respostas automáticas para esse telefone.

Para pausar manualmente:
`POST /handoff/pause` com JSON `{"phone":"5511999999999"}`

Para retomar o robô:
`POST /handoff/resume` com JSON `{"phone":"5511999999999"}`

**Limitações do protótipo:** a fila é em memória (reinícios apagam o estado), não existe painel de operador, e a atribuição à Manu é lógica — a entrega da conversa no inbox humano depende da funcionalidade de atendimento/atribuição disponível no seu Omni. Antes de produção, use armazenamento persistente, autenticação forte nos endpoints de gestão e confirme o contrato REST e o payload real da Omni.
