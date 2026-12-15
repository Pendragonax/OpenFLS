import { Component, DestroyRef, inject } from '@angular/core'
import {UserService} from "./shared/services/user.service";
import {NavigationEnd, Router} from "@angular/router";
import {toV2Url} from "./shared/v2-link";
import {EmployeeDto} from "./shared/dtos/employee-dto.model";
import {interval, ReplaySubject} from "rxjs";
import {TokenStorageService} from "./shared/services/token.storage.service";
import {takeUntilDestroyed} from "@angular/core/rxjs-interop";
import {MatDialog} from "@angular/material/dialog";
import {ChangelogModalComponent} from "./shared/modals/changelog-modal/changelog-modal.component";

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
    styleUrls: ['./app.component.css'],
    standalone: false
})

export class AppComponent {
  private readonly destroyRef = inject(DestroyRef);
  public isMenuCollapsed = true;
  test = false;

  title = 'OpenFLS';
  isAuthenticated: Boolean = false;
  employee: EmployeeDto | null = null;
  role: number = 0

  /** Ziel des Links „Neue Oberfläche“: Gegenstück zur aktuellen Seite. */
  v2Url = toV2Url('/');

  timeLeft$: ReplaySubject<string> = new ReplaySubject<string>();

  constructor(
    private userService: UserService,
    private tokenService: TokenStorageService,
    private router: Router,
    private dialog: MatDialog) { }

  ngOnInit() {
    this.router.events
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(event => {
        if (event instanceof NavigationEnd) {
          this.v2Url = toV2Url(event.urlAfterRedirects);
        }
      });

    this.userService.isAuthenticated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (auth) => {
        this.isAuthenticated = auth;

        if (!auth) {
          this.router.navigate(["/login"]).then();
        }
      }
    });

    this.tokenService.expireTimeString$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(value => this.timeLeft$.next(value));

    this.userService.user$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
      next: (employee) => {
        this.employee = employee

        if (this.employee.access?.role)
          this.role = this.employee.access?.role
      },
      error: () => this.logout()
    } );
  }

  onActivate(event) {
    this.userService.checkAuthentication();
  }

  logout() {
    this.userService.logout();
  }

  openChangelog(): void {
    this.dialog.open(ChangelogModalComponent, {
      width: '95vw',
      maxWidth: '980px',
      maxHeight: '80vh'
    });
  }
}
