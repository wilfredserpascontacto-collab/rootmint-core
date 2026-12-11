/**
 * La cartera de creditos de ML Motors, leida hoja por hoja del expediente.
 *
 * Esta en `src/` y no en un .json aparte por una razon practica: la imagen de
 * produccion solo copia `dist/`, asi que un archivo suelto en `scripts/` no
 * llega al servidor. Compilado como modulo, viaja con el resto del codigo.
 *
 * Lo genero el analisis del archivo «Clientes de ML Motors» del Drive. NO sale
 * de la hoja «Importacion · resumen», que se come creditos: le faltaban seis,
 * entre ellos el camion de Jovina con $14,700 ya cobrados.
 *
 * Nulo significa «el expediente no lo dice». No es cero y no se rellena.
 */

export type CuotaPagada = { vence: string; pago: string; montoCents: number };

export type CreditoParaImportar = {
  codigo: string;
  cliente: string;
  telefono: string | null;
  credito: string;
  cuotaCents: number | null;
  seguroCents: number | null;
  periodicidad: "mensual" | "trimestral";
  plazo: number | null;
  primaCents: number | null;
  precioCents: number | null;
  tasaMilesimas: number | null;
  modo: "saldos" | "plano";
  moraCents: number | null;
  primeraCuota: string | null;
  nota: string;
  cuotasPagadas: CuotaPagada[];
};

export const CREDITOS: CreditoParaImportar[] = [
  {
    "codigo": "C001",
    "cliente": "Balmore Uvence Gutiérrez Ruis",
    "telefono": "6310 9585",
    "credito": "Camión FAW 2T",
    "cuotaCents": 31600,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": 150000,
    "precioCents": 3033600,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2025-01-01",
    "nota": "Pagó $300, $200, $250 y $332 contra una cuota de $316: hay que decir qué cubrió cada uno. Falta plazo y tasa. El vehículo está a nombre de Napoleón.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C002",
    "cliente": "Pedro Santos Isidro Aguilar",
    "telefono": "7662 3131",
    "credito": "Camión FAW c/palangana 2023",
    "cuotaCents": 33600,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 96,
    "primaCents": 0,
    "precioCents": 1500000,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2024-02-19",
    "nota": "96 cuotas anticipadas, sin prima. Total contrato $32,256. La cuota del 19/03/2025 aparece dos veces, y hay compensaciones de $335/$340 en las cuotas 14, 16, 18 y 19. Vehículo a nombre de Napoleón Mejía López.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C003",
    "cliente": "Wilfredo Reyes Rivera Tobías",
    "telefono": "6934 3369",
    "credito": "Camión",
    "cuotaCents": 69225,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 14,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-01-30",
    "nota": "Falta precio, prima y tasa. La cuota del 30/12/2025 aparece dos veces.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C004",
    "cliente": "Jaime Alcides Romero Renderos",
    "telefono": "7966 7565",
    "credito": "Camión FAW blanco 6T",
    "cuotaCents": 47500,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2024-04-20",
    "nota": "Falta precio, prima, plazo y tasa. Cinco pagos con el año que no cuadra con su fila.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C005",
    "cliente": "José Saúl Bran Serrano",
    "telefono": "7237 9474",
    "credito": "Camión",
    "cuotaCents": 35000,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2023-07-04",
    "nota": "El índice «Clientes» dice $9,450 de pagos y la hoja suma $10,500. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": [
      {
        "vence": "2024-05-30",
        "pago": "2024-05-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-06-30",
        "pago": "2024-06-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-07-30",
        "pago": "2024-07-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-08-30",
        "pago": "2024-08-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-09-30",
        "pago": "2024-09-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-10-30",
        "pago": "2024-10-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-11-30",
        "pago": "2024-11-30",
        "montoCents": 35000
      },
      {
        "vence": "2024-12-30",
        "pago": "2024-12-30",
        "montoCents": 35000
      },
      {
        "vence": "2025-01-30",
        "pago": "2025-01-30",
        "montoCents": 35000
      },
      {
        "vence": "2025-02-28",
        "pago": "2025-02-28",
        "montoCents": 35000
      },
      {
        "vence": "2025-03-04",
        "pago": "2025-03-04",
        "montoCents": 35000
      },
      {
        "vence": "2025-04-04",
        "pago": "2025-04-04",
        "montoCents": 35000
      },
      {
        "vence": "2025-05-03",
        "pago": "2025-05-03",
        "montoCents": 35000
      },
      {
        "vence": "2026-06-02",
        "pago": "2026-06-02",
        "montoCents": 35000
      },
      {
        "vence": "2023-07-04",
        "pago": "2023-07-04",
        "montoCents": 35000
      },
      {
        "vence": "2026-08-04",
        "pago": "2026-08-04",
        "montoCents": 35000
      },
      {
        "vence": "2025-09-05",
        "pago": "2025-09-05",
        "montoCents": 35000
      },
      {
        "vence": "2025-10-08",
        "pago": "2025-10-08",
        "montoCents": 35000
      },
      {
        "vence": "2025-11-05",
        "pago": "2025-11-05",
        "montoCents": 35000
      },
      {
        "vence": "2025-12-04",
        "pago": "2025-12-04",
        "montoCents": 35000
      },
      {
        "vence": "2026-01-05",
        "pago": "2026-01-05",
        "montoCents": 35000
      },
      {
        "vence": "2026-02-05",
        "pago": "2026-02-05",
        "montoCents": 35000
      },
      {
        "vence": "2026-03-05",
        "pago": "2026-03-05",
        "montoCents": 35000
      },
      {
        "vence": "2026-04-06",
        "pago": "2026-04-06",
        "montoCents": 35000
      },
      {
        "vence": "2026-05-05",
        "pago": "2026-05-05",
        "montoCents": 35000
      },
      {
        "vence": "2026-06-05",
        "pago": "2026-06-05",
        "montoCents": 35000
      },
      {
        "vence": "2026-07-08",
        "pago": "2026-07-08",
        "montoCents": 35000
      },
      {
        "vence": "2026-08-05",
        "pago": "2026-08-05",
        "montoCents": 35000
      },
      {
        "vence": "2026-09-02",
        "pago": "2026-09-02",
        "montoCents": 35000
      },
      {
        "vence": "2026-11-05",
        "pago": "2026-11-05",
        "montoCents": 35000
      }
    ]
  },
  {
    "codigo": "C006",
    "cliente": "Juan Fernando Osorio Carpio",
    "telefono": "6452 7775",
    "credito": "Camión",
    "cuotaCents": 47500,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-01-02",
    "nota": "Falta precio, prima, plazo y tasa. Cuatro fechas venían mal escritas y ya se leyeron.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C006",
    "cliente": "Juan Fernando Osorio Carpio",
    "telefono": "6452 7775",
    "credito": "Crédito de repuestos",
    "cuotaCents": 8218,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": 315835,
    "tasaMilesimas": 0,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": null,
    "nota": "FALTABA EN EL RESUMEN. Sin intereses. Saldo restante $2,958.35. Se cobra pegado a la cuota del camión: $475.00 + $82.18 = $557.18. Falta saber desde cuándo.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C007",
    "cliente": "Floridalma Leticia Isidro Rivera",
    "telefono": "7063 8627",
    "credito": "Camión",
    "cuotaCents": 46000,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-01-30",
    "nota": "Tres cuotas sin pagar en el calendario. Una fecha decía «30 febrero 2025». Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C008",
    "cliente": "Jovina Concepción Sánchez Rajo",
    "telefono": "7211 1100",
    "credito": "Camión FAW 2.5T",
    "cuotaCents": 67757,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-04-30",
    "nota": "FALTABA EN EL RESUMEN, y son $14,700 ya cobrados. Paga $700 cada mes contra una cuota de $677.57: sobran $22.43 al mes que hay que decidir si son abono o saldo a favor.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C008",
    "cliente": "Jovina Concepción Sánchez Rajo",
    "telefono": "7211 1100",
    "credito": "Pick Up Huanghai",
    "cuotaCents": 53838,
    "seguroCents": 8238,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2026-03-14",
    "nota": "La hoja dice cuota $456.53 + seguro $82.38 = $538.91, pero el índice dice $538.38. Son 53 centavos de diferencia: hay que ver cuál dice el contrato. El seguro lo paga aparte, no va dentro.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C009",
    "cliente": "Miguel Ángel Arias Lue",
    "telefono": null,
    "credito": "Camión FAW 2T",
    "cuotaCents": 47048,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 36,
    "primaCents": 1500000,
    "precioCents": 2857200,
    "tasaMilesimas": 150,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2025-04-30",
    "nota": "Tasa deducida: 15% exacto. OJO: de los $8,836.40, $100 son mora de las cuotas 12 y 13. Al crédito abonaron $8,736.40. Quedan $267.76 a su favor aplicados a la cuota 17. Dos pagos fechados antes de su propia fecha.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C009",
    "cliente": "Miguel Ángel Arias Lue",
    "telefono": null,
    "credito": "Minicargador LTMG",
    "cuotaCents": 71015,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2026-05-22",
    "nota": "Segundo crédito. Paga cada 29. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C-0010",
    "cliente": "Noé Francisco Gonzáles Saravia",
    "telefono": null,
    "credito": "Camión FAW 2024",
    "cuotaCents": 61600,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 60,
    "primaCents": 1500000,
    "precioCents": 4147400,
    "tasaMilesimas": 140,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-05-08",
    "nota": "La tasa SÍ estaba en su hoja: 14%. $26,474 al 14% en 60 cuotas da $616.00 clavado. Tres cuotas sin pagar en el calendario. Paga exacto; los centavos de su hoja son un relleno de Excel.",
    "cuotasPagadas": [
      {
        "vence": "2025-05-08",
        "pago": "2025-05-02",
        "montoCents": 61600
      },
      {
        "vence": "2025-06-08",
        "pago": "2025-06-05",
        "montoCents": 61600
      },
      {
        "vence": "2025-07-08",
        "pago": "2025-07-04",
        "montoCents": 61600
      },
      {
        "vence": "2025-08-08",
        "pago": "2025-08-06",
        "montoCents": 61600
      },
      {
        "vence": "2025-09-08",
        "pago": "2025-09-08",
        "montoCents": 61600
      },
      {
        "vence": "2025-10-08",
        "pago": "2025-10-07",
        "montoCents": 61600
      },
      {
        "vence": "2025-11-08",
        "pago": "2025-11-07",
        "montoCents": 61600
      },
      {
        "vence": "2025-12-08",
        "pago": "2025-12-06",
        "montoCents": 61600
      },
      {
        "vence": "2026-01-08",
        "pago": "2026-01-07",
        "montoCents": 61600
      },
      {
        "vence": "2026-02-08",
        "pago": "2026-02-08",
        "montoCents": 61600
      },
      {
        "vence": "2026-03-08",
        "pago": "2026-03-06",
        "montoCents": 61600
      },
      {
        "vence": "2026-04-08",
        "pago": "2026-04-08",
        "montoCents": 61600
      },
      {
        "vence": "2026-05-08",
        "pago": "2026-05-07",
        "montoCents": 61600
      },
      {
        "vence": "2026-06-08",
        "pago": "2026-06-08",
        "montoCents": 61600
      },
      {
        "vence": "2026-07-08",
        "pago": "2026-07-08",
        "montoCents": 61600
      },
      {
        "vence": "2026-08-08",
        "pago": "2026-08-08",
        "montoCents": 61600
      },
      {
        "vence": "2026-09-08",
        "pago": "2026-09-08",
        "montoCents": 61600
      },
      {
        "vence": "2026-10-08",
        "pago": "2026-10-07",
        "montoCents": 61600
      },
      {
        "vence": "2026-11-08",
        "pago": "2026-11-07",
        "montoCents": 61600
      }
    ]
  },
  {
    "codigo": "C0011",
    "cliente": "Joel Ramos Torres",
    "telefono": null,
    "credito": "Camión",
    "cuotaCents": 77609,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-05-08",
    "nota": "Falta precio, prima, plazo y tasa. El primer pago fue de $780.00, no de $776.09.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0012",
    "cliente": "José Matías Segura Cabrera",
    "telefono": "7850 4640",
    "credito": "Camión",
    "cuotaCents": 56841,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-06-30",
    "nota": "Hay mora dentro de los pagos: el del 14/10/2025 fue $619.64 y el del 12/11/2025 $618.00, con $50 de mora anotados. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0013",
    "cliente": "Milagro del Cármen García",
    "telefono": "7539 4112",
    "credito": "Camión 1",
    "cuotaCents": 47040,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2025-06-27",
    "nota": "FALTABA EN EL RESUMEN. Paga los dos camiones juntos: $1,002 al mes contra $1,001.06 de cuota. Hay que decidir cómo se parte cada pago entre los dos créditos.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0013",
    "cliente": "Milagro del Cármen García",
    "telefono": "7539 4112",
    "credito": "Camión 2",
    "cuotaCents": 53066,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2025-06-27",
    "nota": "El índice le puso $583.36, que es la cuota de Santiago. La hoja dice $530.66. OJO: de los $14,026, su propia hoja dice que $600 son mora pagada (y hay $1,100 de mora generada).",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0014",
    "cliente": "Santiago Ayala Martínez",
    "telefono": "7016 8161",
    "credito": "Camión 1",
    "cuotaCents": 58336,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-06-27",
    "nota": "El resumen le puso $535.97, que es la cuota de su OTRO camión. La hoja dice $583.36. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": [
      {
        "vence": "2025-06-27",
        "pago": "2025-06-27",
        "montoCents": 58336
      },
      {
        "vence": "2025-07-28",
        "pago": "2025-07-28",
        "montoCents": 58336
      },
      {
        "vence": "2025-08-27",
        "pago": "2025-08-27",
        "montoCents": 58336
      },
      {
        "vence": "2025-09-24",
        "pago": "2025-09-24",
        "montoCents": 58336
      },
      {
        "vence": "2025-10-21",
        "pago": "2025-10-21",
        "montoCents": 58336
      },
      {
        "vence": "2025-11-27",
        "pago": "2025-11-27",
        "montoCents": 58336
      },
      {
        "vence": "2025-12-26",
        "pago": "2025-12-26",
        "montoCents": 58336
      },
      {
        "vence": "2026-01-23",
        "pago": "2026-01-23",
        "montoCents": 58336
      },
      {
        "vence": "2026-02-21",
        "pago": "2026-02-21",
        "montoCents": 58336
      },
      {
        "vence": "2026-03-18",
        "pago": "2026-03-18",
        "montoCents": 58336
      },
      {
        "vence": "2026-04-22",
        "pago": "2026-04-22",
        "montoCents": 58336
      },
      {
        "vence": "2026-05-15",
        "pago": "2026-05-15",
        "montoCents": 58336
      },
      {
        "vence": "2026-06-16",
        "pago": "2026-06-16",
        "montoCents": 58336
      }
    ]
  },
  {
    "codigo": "C0014",
    "cliente": "Santiago Ayala Martínez",
    "telefono": "7016 8161",
    "credito": "Camión 2",
    "cuotaCents": 53597,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-11-27",
    "nota": "Paga $536.00 redondo contra una cuota de $535.97. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0015",
    "cliente": "Adilio Omar López Orellana",
    "telefono": null,
    "credito": "Camión 1",
    "cuotaCents": 54811,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-06-03",
    "nota": "Falta precio, prima, plazo y tasa. Tres fechas venían mal escritas y ya se leyeron.",
    "cuotasPagadas": [
      {
        "vence": "2025-06-03",
        "pago": "2025-06-03",
        "montoCents": 54811
      },
      {
        "vence": "2025-07-02",
        "pago": "2025-07-02",
        "montoCents": 54811
      },
      {
        "vence": "2025-08-02",
        "pago": "2025-08-02",
        "montoCents": 54811
      },
      {
        "vence": "2025-09-02",
        "pago": "2025-09-02",
        "montoCents": 54811
      },
      {
        "vence": "2025-10-02",
        "pago": "2025-10-02",
        "montoCents": 54811
      },
      {
        "vence": "2025-11-04",
        "pago": "2025-11-04",
        "montoCents": 54811
      },
      {
        "vence": "2025-12-02",
        "pago": "2025-12-02",
        "montoCents": 54811
      },
      {
        "vence": "2026-01-02",
        "pago": "2026-01-02",
        "montoCents": 54811
      },
      {
        "vence": "2026-02-02",
        "pago": "2026-02-02",
        "montoCents": 54811
      },
      {
        "vence": "2026-03-02",
        "pago": "2026-03-02",
        "montoCents": 54811
      },
      {
        "vence": "2026-04-01",
        "pago": "2026-04-01",
        "montoCents": 54811
      },
      {
        "vence": "2026-05-02",
        "pago": "2026-05-02",
        "montoCents": 54811
      },
      {
        "vence": "2026-06-02",
        "pago": "2026-06-02",
        "montoCents": 54811
      },
      {
        "vence": "2026-07-02",
        "pago": "2026-07-02",
        "montoCents": 54811
      }
    ]
  },
  {
    "codigo": "C0015",
    "cliente": "Adilio Omar López Orellana",
    "telefono": null,
    "credito": "Camión 2",
    "cuotaCents": 59404,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-06-05",
    "nota": "Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": [
      {
        "vence": "2025-06-05",
        "pago": "2025-06-05",
        "montoCents": 59404
      },
      {
        "vence": "2025-07-02",
        "pago": "2025-07-02",
        "montoCents": 59404
      },
      {
        "vence": "2025-08-02",
        "pago": "2025-08-02",
        "montoCents": 59404
      },
      {
        "vence": "2025-09-02",
        "pago": "2025-09-02",
        "montoCents": 59404
      },
      {
        "vence": "2025-10-02",
        "pago": "2025-10-02",
        "montoCents": 59404
      },
      {
        "vence": "2025-11-04",
        "pago": "2025-11-04",
        "montoCents": 59404
      },
      {
        "vence": "2025-12-02",
        "pago": "2025-12-02",
        "montoCents": 59404
      },
      {
        "vence": "2026-01-02",
        "pago": "2026-01-02",
        "montoCents": 59404
      },
      {
        "vence": "2026-02-02",
        "pago": "2026-02-02",
        "montoCents": 59404
      },
      {
        "vence": "2026-03-02",
        "pago": "2026-03-02",
        "montoCents": 59404
      },
      {
        "vence": "2026-04-01",
        "pago": "2026-04-01",
        "montoCents": 59404
      },
      {
        "vence": "2026-05-02",
        "pago": "2026-05-02",
        "montoCents": 59404
      },
      {
        "vence": "2026-06-02",
        "pago": "2026-06-02",
        "montoCents": 59404
      },
      {
        "vence": "2026-07-02",
        "pago": "2026-07-02",
        "montoCents": 59404
      }
    ]
  },
  {
    "codigo": "C0016",
    "cliente": "Tereso de Jesús Ventura Escobar",
    "telefono": "7607 4143",
    "credito": "Camión",
    "cuotaCents": 60460,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2025-08-13",
    "nota": "El 22/10/2025 dice «no pagó», y el 12/11/2025 pagó $1,258.00: son dos cuotas de $604 más $50 de mora. Hay que confirmarlo. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0017",
    "cliente": "Rosa Elvira Estrada de Escamilla",
    "telefono": null,
    "credito": "Tractor y camión",
    "cuotaCents": 98500,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-08-03",
    "nota": "Su hoja desglosa tractor $840.98 y camión $500.00, que suman $1,340.98, pero paga $985.00. Los tres números no cierran: hay que ver si son dos créditos y cuál es la cuota de cada uno.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0018",
    "cliente": "José Ángel Monzón Calderón",
    "telefono": "6310 7853",
    "credito": "Camión",
    "cuotaCents": 70033,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-09-22",
    "nota": "Falta precio, prima, plazo y tasa. «dicembre» y «frebrero» ya se leyeron.",
    "cuotasPagadas": [
      {
        "vence": "2025-09-22",
        "pago": "2025-09-22",
        "montoCents": 70033
      },
      {
        "vence": "2025-10-22",
        "pago": "2025-10-22",
        "montoCents": 70033
      },
      {
        "vence": "2025-11-21",
        "pago": "2025-11-21",
        "montoCents": 70033
      },
      {
        "vence": "2025-12-22",
        "pago": "2025-12-22",
        "montoCents": 70033
      },
      {
        "vence": "2026-01-24",
        "pago": "2026-01-24",
        "montoCents": 70033
      },
      {
        "vence": "2026-02-21",
        "pago": "2026-02-21",
        "montoCents": 70033
      },
      {
        "vence": "2026-03-22",
        "pago": "2026-03-22",
        "montoCents": 70033
      },
      {
        "vence": "2026-04-22",
        "pago": "2026-04-22",
        "montoCents": 70033
      },
      {
        "vence": "2026-05-22",
        "pago": "2026-05-22",
        "montoCents": 70033
      },
      {
        "vence": "2026-06-22",
        "pago": "2026-06-22",
        "montoCents": 70033
      }
    ]
  },
  {
    "codigo": "C0019",
    "cliente": "Héctor Odilio Méndez Córdoba",
    "telefono": "7037 4415",
    "credito": "Camión FAW 10T",
    "cuotaCents": 74691,
    "seguroCents": 14000,
    "periodicidad": "mensual",
    "plazo": 48,
    "primaCents": 2000000,
    "precioCents": 4200000,
    "tasaMilesimas": 80,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2026-06-16",
    "nota": "Se carga sobre saldos porque así lo dice el contrato, pero OJO: al 8% sobre saldos la cuota daría $537.08, y la suya es $606.91 más $140 de seguro. Al 8% PLANO daría $605.00, a $1.91 de la suya. El sistema va a avisar que la cuota no cuadra, y la discrepancia es real: hay que resolverla con el cliente. Además sus abonos son de $874.91, $128 más que la cuota.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0020",
    "cliente": "Marlin José Alas Henríquez",
    "telefono": "7035 2119",
    "credito": "Camión FAW «Tiger»",
    "cuotaCents": 99130,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": 700000,
    "precioCents": 2034000,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": null,
    "nota": "FALTABA EN EL RESUMEN, entero. Su hoja dice «Plazo: NO REGISTRADO» y «Primera cuota: NO REGISTRADA», y avisa: «Vigente, aceptado sin contrato». Sin plazo ni fecha no hay calendario. Capital $13,340.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0021",
    "cliente": "Jorge Humberto Guzmán Pérez",
    "telefono": "7419 8709",
    "credito": "Camión 5080 KXY 4T",
    "cuotaCents": 57536,
    "seguroCents": 9700,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": 2550000,
    "tasaMilesimas": 100,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2026-05-16",
    "nota": "Su hoja dice «Prima Inicial: 478.37», pero ese número es la CUOTA sin seguro: $478.37 + $97.00 de seguro = $575.37. Encaja con su «seguro pendiente $388» (4 meses × $97) y su «deuda total $488» ($388 + $100 de mora). Su prima real no está en ningún lado. Paga 15 de cada mes.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0022",
    "cliente": "Manuel Ángel Menjívar Arteaga",
    "telefono": null,
    "credito": "Camión FAW CA1160P40K2L",
    "cuotaCents": 150700,
    "seguroCents": 14000,
    "periodicidad": "mensual",
    "plazo": 30,
    "primaCents": 1000000,
    "precioCents": 4200000,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2026-07-29",
    "nota": "FALTABA EN EL RESUMEN, entero. Contrato CT029 del 29/06/2026 ante Lic. Velasco Vides. Cuota $1,366.26 + $140 de seguro. Su tasa no sale: $32,000 en 30 cuotas de $1,366.26 no corresponde a ninguna tasa redonda, ni sobre saldos ni plana. Hay que leer el contrato. No hay pagos registrados en el archivo.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0023",
    "cliente": "Jorge Alfredo De Jesús Rodríguez",
    "telefono": "6045 3385",
    "credito": "Pick Up Huanghai N2S 2026",
    "cuotaCents": 88224,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 36,
    "primaCents": 500000,
    "precioCents": 3400000,
    "tasaMilesimas": 60,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2026-04-23",
    "nota": "Verificado: $29,000 al 6% en 36 cuotas da $882.24 al centavo. Su hoja dice que la última cuota es de $882.10 por redondeo, y el sistema hace lo mismo. 30 cuotas sin pagar en el calendario.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0026",
    "cliente": "Omar Alexander López Navas",
    "telefono": "7785 5960",
    "credito": "Tractor",
    "cuotaCents": 89309,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": null,
    "primaCents": null,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-11-16",
    "nota": "Paga $900 redondos contra una cuota de $893.09: sobran $6.91 al mes. Una fecha decía 16/12/2026 y es 2025. Falta precio, prima, plazo y tasa.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0027",
    "cliente": "Erika Lisset Zelaya de Rodríguez",
    "telefono": "6435 5094",
    "credito": "Contrato 01 · Retro ML FS40-35 + Mini LT60",
    "cuotaCents": 633333,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 12,
    "primaCents": 2000000,
    "precioCents": 9600000,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-10-12",
    "nota": "Capital $76,000 en 12 cuotas de $6,333.33 da $76,000 exactos: este contrato NO lleva intereses. Queda pendiente la cuota 12 ($6,333.37). Confirmar que es sin intereses.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0027",
    "cliente": "Erika Lisset Zelaya de Rodríguez",
    "telefono": "6435 5094",
    "credito": "Contrato 02 · Retroexcavadora XCMG",
    "cuotaCents": 378498,
    "seguroCents": null,
    "periodicidad": "mensual",
    "plazo": 18,
    "primaCents": 2000000,
    "precioCents": 8400000,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2025-11-15",
    "nota": "Capital $64,000 en 18 cuotas de $3,784.98 suma $68,129.64: hay $4,129.64 de intereses, pero la tasa no está escrita. El índice menciona además un tercer renglón de $839.19 por el minicargador: hay que ver si es un crédito aparte o parte de éste.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0029",
    "cliente": "Alberto Gabriel Echeverría Aguilar",
    "telefono": "6831 5457",
    "credito": "Camión Tiger 2.5T",
    "cuotaCents": 327500,
    "seguroCents": null,
    "periodicidad": "trimestral",
    "plazo": 4,
    "primaCents": 600000,
    "precioCents": null,
    "tasaMilesimas": null,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": "2026-10-11",
    "nota": "El único trimestral de la cartera: 4 cuotas en 12 meses. El seguro de $85/mes va por cuenta del cliente, así que NO entra en la cuota. Falta el precio. Mora con 5 días hábiles de gracia.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0030",
    "cliente": "José Adilio Palacios Rivas",
    "telefono": "503 7501 1228",
    "credito": "Camión Tiger VR 3T",
    "cuotaCents": 43494,
    "seguroCents": 8500,
    "periodicidad": "mensual",
    "plazo": 60,
    "primaCents": 500000,
    "precioCents": 2147000,
    "tasaMilesimas": 100,
    "modo": "saldos",
    "moraCents": 5000,
    "primeraCuota": "2026-10-05",
    "nota": "FALTABA EN EL RESUMEN. Verificado: $16,470 al 10% en 60 cuotas da $349.94, más $85 de seguro = $434.94. Falta crearlo en el sistema.",
    "cuotasPagadas": []
  },
  {
    "codigo": "C0031",
    "cliente": "Francisca Abigail Pulunto Mismit",
    "telefono": null,
    "credito": "Camión comercial",
    "cuotaCents": 77432,
    "seguroCents": 14000,
    "periodicidad": "mensual",
    "plazo": 72,
    "primaCents": 2000000,
    "precioCents": 5424000,
    "tasaMilesimas": 100,
    "modo": "saldos",
    "moraCents": null,
    "primeraCuota": null,
    "nota": "Tasa deducida: $34,240 al 10% en 72 cuotas da $634.32, más $140 de seguro = $774.32. Pero su hoja dice 2 cuotas pagadas y el resumen cuenta 4 pagos por $22,322.96, que es mucho más que 2 cuotas: hay que ver qué fueron esos pagos. Falta la fecha de la primera cuota.",
    "cuotasPagadas": []
  }
];
