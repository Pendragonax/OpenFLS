import { Component, OnInit } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from "@angular/forms";
import { UserService } from "../../shared/services/user.service";
import { V2_BASE } from "../../shared/v2-link";
import packageJson from "../../../../package.json";

@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.css'],
    standalone: false
})
export class LoginComponent implements OnInit {
  isSubmitting = false;
  loginFailed = false;
  version: string = packageJson.version;
  v2LoginUrl = `${V2_BASE}/login`;

  loginForm = new UntypedFormGroup({
    username: new UntypedFormControl(''),
    password: new UntypedFormControl('')
  });

  constructor(
    private userService: UserService
  ) { }

  ngOnInit(): void { }

  handleSuccess() {
    this.isSubmitting = false;
  }

  handleFailure() {
    this.isSubmitting = false;
    this.loginFailed = true;
  }

  login() {
    this.isSubmitting = true;
    this.loginFailed = false;

    this.userService
      .login(this.loginForm.controls['username'].value, this.loginForm.controls['password'].value)
      .subscribe({
        next: () => this.handleSuccess(),
        error: () => this.handleFailure()
      });
  }
}
