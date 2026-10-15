import { Button } from "./ui/button";
import { AlertTriangle } from "lucide-react";
export function ResourceError({ retry }: { retry: () => void }) {
  return <div role="alert" className="rounded-2xl border border-destructive/20 bg-card p-8 text-center space-y-3"><AlertTriangle className="mx-auto text-destructive" /><p className="font-medium">تعذر تحميل البيانات</p><p className="text-sm text-muted-foreground">تحقق من الاتصال ثم أعد المحاولة.</p><Button variant="outline" onClick={retry}>إعادة المحاولة</Button></div>;
}
