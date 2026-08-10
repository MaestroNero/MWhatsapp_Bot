import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div dir="rtl" className="min-h-screen w-full flex items-center justify-center bg-background text-foreground p-4">
      <Card className="w-full max-w-md border-border bg-card">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-3 items-center">
            <AlertCircle className="h-8 w-8 text-destructive flex-shrink-0" />
            <h1 className="text-2xl font-bold">الصفحة غير موجودة</h1>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            الرابط غير صحيح أو الصفحة نُقلت. عد إلى لوحة التحكم للمتابعة.
          </p>
          <Link href="/" className="inline-flex mt-6 text-sm text-primary hover:underline">
            العودة للرئيسية
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
