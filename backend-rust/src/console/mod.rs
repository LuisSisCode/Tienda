mod inspire;
mod mantenimiento;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.command("app:limpiar-dispositivos").daily();
    schedule.command("app:desactivar-productos-agotados").daily();
    schedule.command("app:backup-database").daily_at("02:00");
    schedule.command("app:recover-tasks").every_five_minutes();
}
