import { InvoicePanel } from "../../src/components/InvoicePanel";
import { colors } from "../../src/theme";
import { StudioHeader } from "../../src/components/StudioHeader";
import { ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function Payments() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ padding: 18, gap: 16, paddingBottom: 120 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <StudioHeader icon="wallet-outline" label="BILLING" title="Payments" subtitle="View your visits, invoices and receipts." />
        <InvoicePanel />
      </ScrollView>
    </SafeAreaView>
  );
}
