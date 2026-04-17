"use client";

import {
  Document,
  Page,
  PDFDownloadLink,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";

const styles = StyleSheet.create({
  page: {
    padding: 24,
    fontSize: 11,
    fontFamily: "Helvetica",
  },
  title: {
    fontSize: 16,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 12,
    marginTop: 14,
    marginBottom: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
    borderBottom: "1 solid #e5e7eb",
    paddingBottom: 4,
  },
});

interface VehicleSummary {
  voertuigNaam: string;
  totaalLiters: number;
  transaksieTelling: number;
}

interface MonthlyReportPdfProps {
  monthLabel: string;
  totalLiters: number;
  sarsToelaatbaar: number;
  nieToelaatbaar: number;
  shortage: number;
  vehicleRows: VehicleSummary[];
}

function MonthlyReportDocument(props: MonthlyReportPdfProps) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>Hills Diesel Maandverslag - {props.monthLabel}</Text>

        <View style={styles.row}>
          <Text>Totaal Liters</Text>
          <Text>{props.totalLiters.toFixed(2)} L</Text>
        </View>
        <View style={styles.row}>
          <Text>SARS Toelaatbaar</Text>
          <Text>{props.sarsToelaatbaar.toFixed(2)} L</Text>
        </View>
        <View style={styles.row}>
          <Text>Nie Toelaatbaar</Text>
          <Text>{props.nieToelaatbaar.toFixed(2)} L</Text>
        </View>
        <View style={styles.row}>
          <Text>Tekort/Oorskot</Text>
          <Text>{props.shortage.toFixed(2)} L</Text>
        </View>

        <Text style={styles.subtitle}>Voertuig Opsomming</Text>
        {props.vehicleRows.map((row) => (
          <View key={row.voertuigNaam} style={styles.row}>
            <Text>{row.voertuigNaam}</Text>
            <Text>
              {row.totaalLiters.toFixed(2)} L ({row.transaksieTelling} transaksies)
            </Text>
          </View>
        ))}
      </Page>
    </Document>
  );
}

export function MonthlyReportPdfButton(props: MonthlyReportPdfProps) {
  return (
    <PDFDownloadLink
      document={<MonthlyReportDocument {...props} />}
      fileName={`hills-diesel-verslag-${props.monthLabel}.pdf`}
      className="inline-flex rounded-xl bg-emerald-700 px-4 py-3 text-base font-semibold text-white"
    >
      {({ loading }) =>
        loading ? "Berei PDF voor..." : "Genereer PDF: Totaal per Maand"
      }
    </PDFDownloadLink>
  );
}
