import { Component, type ReactNode } from "react";
import { Button } from "./ui/button";

/** Keeps one broken page from blanking the whole app; offers a reload. */
export class PageErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("[UI] Page crashed:", error);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div dir="rtl" role="alert" className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="font-display text-lg font-medium">تعذر عرض هذه الصفحة</p>
        <p className="max-w-md text-sm text-muted-foreground">حدث خطأ غير متوقع أثناء عرض البيانات. أعد تحميل الصفحة، وإن تكرر الخطأ راجع سجل الخادم.</p>
        <code className="max-w-md truncate rounded bg-muted px-2 py-1 text-xs" dir="ltr">{this.state.error.message}</code>
        <Button onClick={() => location.reload()}>إعادة التحميل</Button>
      </div>
    );
  }
}
