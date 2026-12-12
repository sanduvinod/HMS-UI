import { createActionGroup, emptyProps, props } from '@ngrx/store';
import { EmployeeFormValue, EmployeeHistory, EmployeeListFilter, EmployeeListResponse, EmployeeRow, IssuedLogin } from '../models/employee.model';
import { ServerRole } from '../services/employees-http.service';

export const EmployeeActions = createActionGroup({
  source: 'Employees',
  events: {
    'Load Employees': props<{ filters?: Partial<EmployeeListFilter> }>(),
    'Load Employees Success': props<{ response: EmployeeListResponse }>(),
    'Load Employees Failure': props<{ error: string }>(),
    'Search Changed': props<{ term: string }>(),
    'Reset Filters': emptyProps(),
    'Refresh Employees': emptyProps(),

    'Load Employee': props<{ apiId: string }>(),
    'Load Employee Success': props<{ employee: EmployeeRow }>(),
    'Load Employee Failure': props<{ error: string }>(),
    'Load History': props<{ apiId: string }>(),
    'Load History Success': props<{ history: EmployeeHistory }>(),
    'Load History Failure': props<{ error: string }>(),
    'Clear Current': emptyProps(),

    'Add Employee': props<{ value: EmployeeFormValue; role: ServerRole }>(),
    'Update Employee': props<{ apiId: string; value: EmployeeFormValue; previous: EmployeeRow; role: ServerRole | null }>(),
    'Change Status': props<{ apiId: string; reason: string }>(),
    'Reset Login': props<{ employee: EmployeeRow }>(),
    'Save Success': props<{ employee: EmployeeRow; message: string; issued: IssuedLogin | null }>(),
    'Save Failure': props<{ error: string }>(),
    'Reset Save Status': emptyProps(),
    'Clear Issued': emptyProps(),
  },
});
