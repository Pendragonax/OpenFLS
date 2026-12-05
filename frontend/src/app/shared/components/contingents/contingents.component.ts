import {Component, EventEmitter, Input, OnChanges, OnInit, Output, SimpleChanges} from '@angular/core';
import {deleteFailureMessage} from '../../../shared/helpers/delete-error';
import {ContingentDto} from "../../dtos/contingent-dto.model";
import {UntypedFormControl, UntypedFormGroup, Validators} from "@angular/forms";
import {NgbModal} from "@ng-bootstrap/ng-bootstrap";
import {EmployeeDto} from "../../dtos/employee-dto.model";
import {InstitutionDto} from "../../dtos/institution-dto.model";
import {combineLatest, ReplaySubject} from "rxjs";
import {ContingentsService} from "../../services/contingents.service";
import {DateAdapter, MAT_DATE_FORMATS, MAT_DATE_LOCALE, MAT_NATIVE_DATE_FORMATS, NativeDateAdapter} from "@angular/material/core";
import {InstitutionService} from "../../services/institution.service";
import {Sort} from "@angular/material/sort";
import {Comparer} from "../../services/comparer.helper";
import {EmployeeService} from "../../services/employee.service";
import {TablePageComponent} from "../table-page.component";
import {HelperService} from "../../services/helper.service";
import {Converter} from "../../services/converter.helper";
import {UserService} from "../../services/user.service";
import {InstitutionViewModel} from "../../models/institution-view.model";
import {EmployeeViewModel} from "../../models/employee-view.model";
import {createStartEndValidator} from "../../validators/start-end-validator";

@Component({
    selector: 'app-contingents',
    templateUrl: './contingents.component.html',
    styleUrls: ['./contingents.component.css'],
    providers: [
        { provide: MAT_DATE_LOCALE, useValue: 'de-DE' },
        {
            provide: DateAdapter,
            useClass: NativeDateAdapter,
            deps: [MAT_DATE_LOCALE],
        },
        { provide: MAT_DATE_FORMATS, useValue: MAT_NATIVE_DATE_FORMATS },
    ],
    standalone: false
})
export class ContingentsComponent
  extends TablePageComponent<ContingentDto, [EmployeeDto, InstitutionDto, ContingentDto, boolean]>
  implements OnInit, OnChanges {

  // INPUTS OUTPUTS
  @Input() employeeView$: ReplaySubject<EmployeeViewModel> = new ReplaySubject<EmployeeViewModel>();
  @Input() institutionView$: ReplaySubject<InstitutionViewModel> = new ReplaySubject<InstitutionViewModel>();
  @Input() hideEmployeeColumn: boolean = false;
  @Input() hideInstitutionColumn: boolean = false;
  @Input() showArchivedEmployees: boolean = false;
  @Input() showArchivedEmployeesToggleVisible: boolean = false;
  @Input() set hideAddButton(value: boolean) {
    this.hideAddButtonByInput = value;
    this.updateResolvedHideAddButton();
  }
  get hideAddButton(): boolean {
    return this.hideAddButtonByInput;
  }
  // Backward-compatible alias in case templates still use the old typo.
  @Input() set hideAddutton(value: boolean) {
    this.hideAddButton = value;
  }
  @Output() addedValueEvent = new EventEmitter<ContingentDto>();
  @Output() updatedValueEvent = new EventEmitter<ContingentDto>();
  @Output() deletedValueEvent = new EventEmitter<ContingentDto>();
  @Output() showArchivedEmployeesChange = new EventEmitter<boolean>();

  // VARs
  tableColumns = ['employee', 'institution', 'start', 'end', 'hours', 'actions'];
  employeeView: EmployeeViewModel | null = null;
  institutionView: InstitutionViewModel | null = null;
  private hideAddButtonByInput = false;
  resolvedHideAddButton = false;
  leadingInstitutions : InstitutionDto[] = [];
  employees : EmployeeDto[] = [];
  institutions: InstitutionDto[] = [];
  contingents : [EmployeeDto, InstitutionDto, ContingentDto, boolean][] = [];
  minEndDate = new Date();

  // FILTER
  filterDate : Date | null = null;
  filterInstitutionId : number | null = null;
  filterEmployeeId : number | null = null;

  // FORMs
  infoForm = new UntypedFormGroup({
    start: new UntypedFormControl({value:Date.now(), disabled: false}, Validators.compose([
        Validators.required])),
    end: new UntypedFormControl({value:null, disabled: false}),
    hours: new UntypedFormControl({value:0, disabled: false}, Validators.compose([
      Validators.required])),
    institution: new UntypedFormControl()
  }, { validators: createStartEndValidator })

  override filterForm = new UntypedFormGroup({
    searchString: new UntypedFormControl(""),
    date: new UntypedFormControl(),
    institution: new UntypedFormControl(),
    employee: new UntypedFormControl(),
  });

  public get startControl() { return this.infoForm.controls['start']; }

  public get endControl() { return this.infoForm.controls['end']; }

  public get hoursControl() { return this.infoForm.controls['hours']; }

  public get institutionControl() { return this.infoForm.controls['institution']; }

  public get dateFilterControl() { return this.filterForm.controls['date']; }

  public get institutionFilterControl() { return this.filterForm.controls['institution']; }

  public get employeeFilterControl() { return this.filterForm.controls['employee']; }

  constructor(
    private contingentService: ContingentsService,
    private institutionService: InstitutionService,
    private employeeService: EmployeeService,
    private comparer: Comparer,
    private converter: Converter,
    private userService: UserService,
    override modalService: NgbModal,
    override helperService: HelperService) {
    super(modalService, helperService);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['showArchivedEmployees'] && !changes['showArchivedEmployees'].firstChange && (this.institutionView != null || this.employeeView != null)) {
      this.loadContingents();
    }
  }

  getNewValue(): ContingentDto {
    const dto = new ContingentDto();
    dto.employeeId = this.employeeView?.dto.id ?? 0;

    return dto;
  }

  loadValues() {
    // load institutions
    combineLatest([
      this.institutionService.allValues$,
      this.userService.leadingInstitutions$,
      this.userService.isAdmin$
    ])
      .subscribe(([institutions, leadingIds, isAdmin]) => {
        this.institutions = institutions;
        this.leadingInstitutions = institutions.filter(x => isAdmin || leadingIds.some(y => y == x.id));
      });

    // load employees
    this.employeeService
      .allValues$
      .subscribe(values => this.employees = values);

    // load contingents by employee
    this.employeeView$.subscribe({
      next: (value) => {
        this.institutionView = null;
        this.employeeView = value;
        this.updateResolvedHideAddButton();

        this.loadContingents();
      }
    })

    // load contingents by institution
    this.institutionView$.subscribe({
      next: (value) => {
        this.institutionView = value;
        this.employeeView = null;
        this.updateResolvedHideAddButton();

        this.loadContingents();
      }
    })
  }

  private updateResolvedHideAddButton() {
    const hiddenByContext = this.employeeView != null
      ? !this.employeeView.editable
      : this.institutionView != null
        ? !this.institutionView.editable
        : false;

    this.resolvedHideAddButton = this.hideAddButtonByInput || hiddenByContext;
  }

  loadContingents() {
    if (this.employeeView != null) {
      this.contingentService
        .getCombinationByEmployeeId(this.employeeView.dto.id, this.showArchivedEmployees)
        .subscribe((contingents) => {
          this.sourceTableData = contingents;
          this.setTableData(contingents);
        });
    }
    else if (this.institutionView != null) {
      this.contingentService
        .getCombinationByInstitutionId(this.institutionView.dto.id, this.showArchivedEmployees)
        .subscribe({
          next: (values) => {
            this.sourceTableData = values;
            this.setTableData(values);
          }
        })
    }
  }

  isArchivedEmployeeContingent(contingent: [EmployeeDto, InstitutionDto, ContingentDto, boolean]): boolean {
    return contingent[0]?.archived ?? false;
  }

  onArchivedVisibilityChanged(showArchivedEmployees: boolean) {
    this.showArchivedEmployeesChange.emit(showArchivedEmployees);
  }

  initFormSubscriptions() {
    // Das Feld erfasst Stunden (Dezimal); gespeichert werden ganze Minuten.
    this.hoursControl.valueChanges.subscribe(value => this.editValue.weeklyMinutes = Math.round(Number(value ?? 0) * 60));
    this.startControl.valueChanges.subscribe(value => {
      if (value != null) {
        this.editValue.start = this.converter.formatDate(new Date(value.toString()));

        const newMinDate = new Date(value.toString());
        newMinDate.setDate(newMinDate.getDate() + 1);
        this.minEndDate = newMinDate;
      }
    });
    this.endControl.valueChanges.subscribe(value => {
      if (value != null) {
        this.editValue.end = this.converter.formatDate(new Date(value.toString()));
      } else {
        this.editValue.end = null;
      }
    });
    this.institutionControl.valueChanges.subscribe(value => {
      if (value != null) {
        this.editValue.institutionId = value;
      }
    });
  }

  override initFilterFormSubscriptions() {
    super.initFilterFormSubscriptions();

    this.dateFilterControl.valueChanges.subscribe((value) => this.setFilterDate(value));
    this.institutionFilterControl.valueChanges.subscribe((value) => this.setFilterInstitution(value));
    this.employeeFilterControl.valueChanges.subscribe((value) => this.setFilterInstitution(value));
  }

  fillEditForm(value: ContingentDto) {
    this.hoursControl.setValue(value.weeklyMinutes / 60);
    this.startControl.setValue(value.start);
    this.endControl.setValue(value.end);
    this.institutionControl.setValue(value.institutionId);
  }

  setTableData(combination) {
    this.filteredTableData = combination;
    this.tableSource.data = this.filteredTableData;

    this.refreshTablePage();
  }

  resetEnd() {
    this.endControl.setValue(null);
  }

  setFilterDate(event) {
    this.filterDate = event != null ? new Date(event.toString()) : null;
    this.filterTableData();
  }

  resetFilterDate() {
    this.dateFilterControl.setValue(null);
  }

  setFilterInstitution(value) {
    this.filterInstitutionId = value != null ? value : null;
    this.filterTableData();
  }

  filterTableData() {
    let filterData = this.sourceTableData;

    // filter by date
    if (this.filterDate != null) {
      filterData = filterData.filter(x => {
        const filterDate = new Date(this.filterDate!!);
        const startDate = new Date(x[2].start);
        const endDate = x[2].end ? new Date(x[2].end) : null;

        if (endDate != null) {
          return filterDate >= startDate && filterDate <= endDate;
        }

        return filterDate > startDate;
      });
    }

    // filter by institution
    if (this.filterInstitutionId != null) {
      filterData = filterData.filter(x => x[1].id == this.filterInstitutionId);
    }

    // filter by employee
    if (this.filterEmployeeId != null) {
      filterData = filterData.filter(x => x[0].id == this.filterEmployeeId);
    }

    this.filteredTableData = filterData;
    this.setTableData(this.filteredTableData);
  }

  create(contingent: ContingentDto) {
    if (this.isSubmitting)
      return;

    this.isSubmitting = true;

    this.contingentService
      .create(contingent)
      .subscribe({
        next: (value) => {
          this.addedValueEvent.emit(value);
          this.handleSuccess("Kontingent gespeichert");
          },
        error: () => this.handleFailure("Fehler beim speichern")
      })
  }

  update(contingent: ContingentDto) {
    if (this.isSubmitting)
      return;

    this.isSubmitting = true;

    this.contingentService
      .update(contingent.id, contingent)
      .subscribe({
        next: (value) => {
          this.updatedValueEvent.emit(value);
          this.handleSuccess("Kontingent gespeichert");
          },
        error: () => this.handleFailure("Fehler beim speichern")
      })
  }

  delete(contingent: ContingentDto) {
    this.contingentService
      .delete(contingent.id)
      .subscribe({
        next: (value) => {
          this.updatedValueEvent.emit(value);
          this.handleSuccess("Kontingent gelöscht");
        },
        error: (error) => this.handleFailure(deleteFailureMessage(error))
      })
  }

  getLocalDateString(date: string | null) : string {
    return this.converter.getLocalDateString(date);
  }

  sortData(sort: Sort) {
    const data = this.contingents.slice();
    if (!sort.active || sort.direction === '') {
      this.tableSource.data = data;
      return;
    }

    this.tableSource.data = data.sort((a, b) => {
      const isAsc = sort.direction === 'asc';
      switch (sort.active) {
        case this.tableColumns[0]:
          return this.comparer.compare(a[0].lastName, b[0].lastName, isAsc);
        case this.tableColumns[1]:
          return this.comparer.compare(a[1].name, b[1].name, isAsc);
        case this.tableColumns[2]:
          return this.comparer.compare(a[2].start, b[2].start, isAsc);
        case this.tableColumns[3]:
          return this.comparer.compare(a[2].end ?? "", b[2].end ?? "", isAsc);
        case this.tableColumns[4]:
          return this.comparer.compare(a[2].weeklyMinutes, b[2].weeklyMinutes, isAsc);
        default:
          return 0;
      }
    });
  }
}
